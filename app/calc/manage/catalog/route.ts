import { revalidatePath } from 'next/cache';
import { sql } from '@lib/db';
import { requireRole } from '@lib/requireRole';
import { jsonOriginError, PRIVATE_HEADERS } from '@lib/requestSecurity';
import { managedImageKey } from '@lib/imageReplacements';
import { type Entry, type Row, problem, periods, isKind, integer } from '../../_lib/engine';
import { catalog } from '../../_lib/server';
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: PRIVATE_HEADERS });
export async function GET(req: Request) {
  const auth = await requireRole(['admin']);
  if (!auth.ok) return reply({}, auth.status);
  const kind = new URL(req.url).searchParams.get('kind') ?? '';
  if (!isKind(kind)) return reply({}, 400);
  return reply(await catalog(kind));
}
const valid = (s: unknown): s is string => typeof s === 'string' && !!s.trim() && s.length <= 90;
const image = (s: unknown) =>
  s === undefined ||
  s === '' ||
  (typeof s === 'string' && s.length <= 600 && s.startsWith('https://') && !!managedImageKey(s));
function clean(e: Entry, box: boolean): Entry | null {
  if (
    !e ||
    !valid(e.name) ||
    (!box && (e.name.trim() === '직접 구성' || !periods.some((p) => p === e.period))) ||
    !image(e.image) ||
    typeof e.equal !== 'boolean' ||
    !Array.isArray(e.rows) ||
    e.rows.length > 100
  )
    return null;
  const rows: Row[] = [];
  for (const r of e.rows) {
    if (!r || !valid(r.name) || !image(r.image) || !Number.isFinite(r.chance)) return null;
    rows.push({ name: r.name.trim(), image: r.image, min: r.min, max: r.max, chance: r.chance });
  }
  return {
    name: e.name.trim(),
    image: e.image,
    rows,
    equal: box && e.equal,
    ...(!box ? { rp: e.rp, period: e.period, ended: e.ended === true } : {}),
  };
}
export async function PUT(req: Request) {
  const err = jsonOriginError(req);
  if (err) return err;
  const auth = await requireRole(['admin']);
  if (!auth.ok) return reply({}, auth.status);
  const raw = await req.text();
  if (raw.length > 400000) return reply({}, 413);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return reply({}, 400);
  }
  const { kind, revision, index, entry } = body ?? {};
  if (!isKind(kind) || !integer(revision, 0, 2147483646) || !integer(index, 0, 199)) return reply({}, 400);
  const current = await catalog(kind);
  if (current.revision !== revision || index > current.entries.length) return reply({}, 409);
  const entries = current.entries.slice();
  if (entry === null) {
    if (index >= entries.length) return reply({}, 400);
    entries.splice(index, 1);
  } else {
    const value = clean(entry, kind === 'box');
    const original = current.entries[index];
    const pending = kind === 'package' && !!original?.legacyId && !original.rows.length;
    if (value && original?.legacyId) value.legacyId = original.legacyId;
    if (value?.rows.length) {
      // Only exact, state-qualified names can bind to an approved item.
      const items = await sql`select id,name from rdcalc.item`;
      const links = new Map(items.map((i) => [i.name, i.id]));
      if (kind === 'package') links.set('황금 열쇠 (거래 불가)', 222);
      for (const row of value.rows) row.itemId = links.get(row.name);
    }
    if (
      !value ||
      problem(value, kind === 'box', pending) ||
      entries.some((e, i) => i !== index && e.name === value.name)
    )
      return reply({}, 400);
    entries[index] = value;
  }
  const json = JSON.stringify(entries);
  if (Buffer.byteLength(json) > 350000) return reply({}, 413);
  const rows =
    revision === 0
      ? await sql`insert into rdcalc.catalog(kind,revision,entries) values(${kind},1,${json}::text::jsonb) on conflict(kind) do nothing returning revision`
      : await sql`update rdcalc.catalog set entries=${json}::text::jsonb, revision=revision+1,updated_at=now() where kind=${kind} and revision=${revision} returning revision`;
  if (!rows.length) return reply({}, 409);
  revalidatePath('/calc/data/' + kind);
  return reply({ entries, revision: revision + 1 });
}
