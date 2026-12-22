import 'server-only';
import { sql } from '@lib/db';
import type { Catalog, Kind, Weapon, Mob } from './engine';
import boxes from './box.json';

export async function catalog(kind: Kind): Promise<Catalog> {
  const [row] = await sql<Catalog[]>`select revision,entries from rdcalc.catalog where kind=${kind}`;
  return row ?? { entries: kind === 'box' ? boxes : [], revision: 0 };
}
export async function source(kind: string) {
  if (kind === 'price') {
    const rows = await sql`select id,name,weapon_id as "weaponId",quote,valuation,
        to_char(quoted_at at time zone 'Asia/Seoul','YYYY-MM-DD') as date
        from rdcalc.item where not fixed order by id`;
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
