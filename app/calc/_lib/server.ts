import 'server-only';
import { createHash } from 'node:crypto';
import { sql, withTx } from '@lib/db';
import type { Catalog, Kind, Weapon, Mob, Entry } from './engine';

export async function catalog(kind: Kind): Promise<Catalog> {
  const [row] = await sql<Catalog[]>`
    select revision,coalesce((select jsonb_agg(entry order by position)
      from rdcalc.collection_entries e where e.kind=v.kind),'[]'::jsonb) as entries
    from rdcalc.catalog_revision v where v.kind=${kind}`;
  if (!row) throw new Error('Missing RDCalc catalog revision');
  return row;
}
export async function source(kind: string) {
  if (kind === 'price') {
    const rows = await sql`select i.id,i.name,i.weapon_id as "weaponId",p.prices[i.slot] as quote,i.valuation
        from rdcalc.item i left join public.price_items p on p.id=i.wiki_id
        where not i.fixed order by i.id`;
    return Object.fromEntries(rows.map((r) => [r.id, r]));
  }
  if (kind === 'weapon')
    return await sql<
      Weapon[]
    >`select id,name,grade,array[red,yellow,green,blue,purple] as stones from rdcalc.weapon order by id`;
  if (kind === 'mob')
    return await sql<
      Mob[]
    >`select id,name,area,stack,item,rare,coalesce(pocket,0)::float8 as pocket from rdcalc.mob order by id`;
  if (kind === 'box' || kind === 'package') return catalog(kind);
  return null;
}

// Include a stable fingerprint so the admin can confirm the regenerated cache.
export async function priceSnapshot() {
  const data = await source('price');
  return { data, version: createHash('sha256').update(JSON.stringify(data)).digest('hex') };
}

// Lock the collection revision, then edit just one parent and its own components.
export async function saveCatalog(kind: Kind, revision: number, index: number, entry: Entry | null) {
  return withTx(async (tx) => {
    const [version] = await tx`select revision from rdcalc.catalog_revision where kind=${kind} for update`;
    if (!version || version.revision !== revision) return false;
    const ids = await tx<
      { id: number; position: number }[]
    >`select id,position from ${tx('rdcalc.' + kind)} order by position`;
    if (index > ids.length || (!entry && index === ids.length)) return false;
    const original = ids[index];
    const image = entry?.image || null;
    if (!entry) {
      await tx`delete from ${tx('rdcalc.' + kind)} where id=${original.id}`;
    } else if (kind === 'package') {
      const [p] = original
        ? await tx`update rdcalc.package set name=${entry.name},image=${image},rp=${entry.rp!},
          period=${entry.period!},ended=${!!entry.ended} where id=${original.id} returning id`
        : await tx`insert into rdcalc.package(position,legacy_id,name,image,rp,period,ended)
          values(${(ids.at(-1)?.position ?? 0) + 1},${entry.legacyId ?? null},${entry.name},${image},${entry.rp!},${entry.period!},${!!entry.ended}) returning id`;
      await tx`delete from rdcalc.package_item where package_id=${p.id}`;
      if (entry.rows.length)
        await tx`insert into rdcalc.package_item(package_id,position,item_id,name,image,quantity)
        select ${p.id},ord,(r->>'itemId')::int,r->>'name',nullif(r->>'image',''),(r->>'min')::int
        from jsonb_array_elements(${JSON.stringify(entry.rows)}::text::jsonb) with ordinality x(r,ord)`;
    } else {
      const [b] = original
        ? await tx`update rdcalc.box set name=${entry.name},image=${image},equal=${entry.equal}
          where id=${original.id} returning id`
        : await tx`insert into rdcalc.box(position,name,image,equal)
          values(${(ids.at(-1)?.position ?? 0) + 1},${entry.name},${image},${entry.equal}) returning id`;
      await tx`delete from rdcalc.box_item where box_id=${b.id}`;
      if (entry.rows.length)
        await tx`insert into rdcalc.box_item(box_id,position,item_id,name,image,min_quantity,max_quantity,chance)
        select ${b.id},ord,(r->>'itemId')::int,r->>'name',nullif(r->>'image',''),(r->>'min')::int,(r->>'max')::int,(r->>'chance')::numeric
        from jsonb_array_elements(${JSON.stringify(entry.rows)}::text::jsonb) with ordinality x(r,ord)`;
    }
    await tx`update rdcalc.catalog_revision set revision=revision+1 where kind=${kind}`;
    return true;
  });
}
