import { revalidatePath } from 'next/cache';
import { sql, withTx } from '@lib/db';
import { requireRole } from '@lib/requireRole';
import { jsonOriginError, PRIVATE_HEADERS } from '@lib/requestSecurity';
import { integer, price, validRange } from '../../_lib/engine';

const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: PRIVATE_HEADERS });
const review = () => sql`
  select i.id,i.name,i.quote,i.valuation,i.revision,i.wiki_id is not null as linked,
    p.prices[i.slot] as candidate,
    to_char(p.updated_at at time zone 'Asia/Seoul','YYYY-MM-DD') as date
  from rdcalc.item i left join public.price_items p on p.id=i.wiki_id
  where not i.fixed order by i.id`;
export async function GET() {
  const auth = await requireRole(['admin']);
  if (!auth.ok) return reply({}, auth.status);
  return reply(await review());
}
type Change = { id: number; revision: number; value: string | null };
const conflict = new Error('Price changed during review');
export async function PUT(req: Request) {
  const err = jsonOriginError(req);
  if (err) return err;
  const auth = await requireRole(['admin']);
  if (!auth.ok) return reply({}, auth.status);
  const raw = await req.text();
  if (raw.length > 50000) return reply({}, 413);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return reply({}, 400);
  }
  const { mode, changes } = body ?? {};
  const wiki = mode === 'wiki';
  if ((!wiki && mode !== 'valuation') || !Array.isArray(changes) || !changes.length || changes.length > 500)
    return reply({}, 400);
  const seen = new Set<number>();
  for (const c of changes as Change[]) {
    if (
      !c ||
      !integer(c.id) ||
      !integer(c.revision, 1, 2147483646) ||
      seen.has(c.id) ||
      (c.value !== null &&
        (typeof c.value !== 'string' ||
          c.value.length > 36 ||
          (wiki ? !validRange(c.value) : price(c.value) === null)))
    )
      return reply({}, 400);
    seen.add(c.id);
  }
  const payload = JSON.stringify(changes);
  try {
    await withTx(async (tx) => {
      const updated = wiki
        ? await tx`
        with requested as (select * from jsonb_to_recordset(${payload}::text::jsonb)
          as x(id int,revision int,value text))
        update rdcalc.item i set quote=p.prices[i.slot],quoted_at=p.updated_at,revision=i.revision+1
        from requested r,public.price_items p
        where i.id=r.id and i.revision=r.revision and not i.fixed and p.id=i.wiki_id
          and p.prices[i.slot] is not distinct from r.value and i.quote is distinct from r.value
        returning i.id`
        : await tx`
        update rdcalc.item i set valuation=r.value,revision=i.revision+1
        from jsonb_to_recordset(${payload}::text::jsonb) as r(id int,revision int,value text)
        where i.id=r.id and i.revision=r.revision and not i.fixed returning i.id`;
      if (updated.length !== changes.length) throw conflict;
    });
  } catch (e) {
    if (e === conflict) return reply({}, 409);
    throw e;
  }
  revalidatePath('/calc/data/price');
  return reply(await review());
}
