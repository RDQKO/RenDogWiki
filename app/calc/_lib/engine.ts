export const levels = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
export const colors = ['빨강', '노랑', '초록', '파랑', '보라'];
export const scrolls = [
  '지불 안 함',
  '프레폴레의 안전 주문서',
  '프레폴레 보급형 주문서',
  '프레폴레 하급 주문서',
  '프레폴레의 주문서',
  '프레폴레의 최상급 주문서',
  '프레폴레의 황금 고서',
  '프레폴레의 봉인 고서',
];
export const requirements = {
  '에픽 · 유니크': 5,
  레전드: 12,
  디바인: 18,
  슈페리얼: 35,
  '룬 · 주문서': 3,
  기타: 2,
};
export const unit = (level: number) => 4 ** (level - 1);
export function split(total: number) {
  return levels.map((l) => Math.floor(total / unit(l)) % (l === 10 ? Infinity : 4));
}
// RDCalc colors in descending order, 10강 to 1강.
export const palette = [
  '#5E2569',
  '#B746F8',
  '#F39C12',
  '#E74C3C',
  '#3498DB',
  '#1ABC9C',
  '#309C49',
  '#F1C40F',
  '#DDB89E',
  '#34495E',
];
export function segments(total: number): { level: number; text: string }[] {
  if (!Number.isSafeInteger(total) || total < 0) return [];
  const parts = split(total).flatMap((n, i) => {
    if (!n) return [];
    const token = String(levels[i]) + n;
    return [{ level: levels[i], text: token }];
  });
  // If a three-or-more-digit 10강 quantity is indistinguishable from
  // lower grades, retain only a slash boundary to keep copied values exact.
  if (parts[0]?.level === 10 && countsAmbiguous(parts, total)) {
    parts[0].text += '/';
    if (parts.length === 1) parts.push({ level: 0, text: '0' });
  }
  if (!parts.length) parts.push({ level: 0, text: '0' });
  return parts;
}
function countsAmbiguous(parts: { text: string }[], total: number) {
  return parseStone(parts.map((p) => p.text).join('')) !== total;
}
export function compact(total: number) {
  return segments(total)
    .map((part) => part.text)
    .join('');
}
// A lone 0 is an explicit zero. Missing or invalid input must never count as free.
export function parseStone(text: string): number | null {
  let s = text.trim().replace(/\s/g, '');
  if (s === '0') return 0;
  if (!s || s.length > 40) return null;
  let total = 0;
  if (s.startsWith('10')) {
    const colon = s[2] === ':';
    s = s.slice(colon ? 3 : 2);
    if (!/^[1-9]\d*$/.test(s)) return null;
    // Plain digits use the original one/two-digit convention. For longer
    // counts, look for a valid suffix if that convention cannot parse it.
    let digits = s.length % 2 ? 1 : 2;
    while (digits < s.length && !/^(?:[1-9][1-9])*$/.test(s.slice(digits))) digits += 2;
    total = Number(s.slice(0, digits)) * unit(10);
    s = s.slice(digits);
  }
  if (!/^(?:[1-9][1-9])*$/.test(s)) return null;
  for (let i = 0; i < s.length; i += 2) total += unit(+s[i]) * +s[i + 1];
  return Number.isSafeInteger(total) ? total : null;
}
export function price(s: string) {
  const match = /^10:?([1-9]\d{2,})\/((?:[1-9][1-9])+|0)$/.exec(s.trim());
  if (!match) return parseStone(s);
  const n = Number(match[1]) * unit(10) + (match[2] ? parseStone(match[2])! : 0);
  return Number.isSafeInteger(n) ? n : null;
}
export function fixed(name: string) {
  const level = /^(10|[1-9])강[ _]*강화석$/.exec(name.trim());
  return level ? unit(+level[1]) : null;
}
export type Mob = {
  id: number;
  area: string;
  name: string;
  stack: number;
  item: number;
  rare: number;
  pocket: number;
};
export type Weapon = { id: number; name: string; grade: string; stones: number[] };
export function hunt(mob: Mob, kills: number, minutes: number, hours: number) {
  const count = Math.floor(kills / minutes) * 60;
  const rare = mob.rare ? Math.floor(count * 0.0067) : 0;
  const normal = Math.floor(count / mob.stack) * price(String(mob.item))!;
  return {
    loot: count * hours,
    rare: rare * hours,
    pockets: (count * mob.pocket * hours) / 100,
    normal: normal * hours,
    total: (normal + rare * price(String(mob.rare))!) * hours,
  };
}
export function barter(crystal: number, voidPrice: number, required: number) {
  const recipe = crystal * 5 + voidPrice * 3;
  const essence = Math.floor((recipe * 10) / 3);
  const attempt = essence * required;
  return { recipe, essence, attempt, expected: Math.floor((attempt * 10) / 3) };
}
export type Row = { itemId?: number; name: string; image?: string; min: number; max: number; chance: number };
export const periods = ['주간', '월간', '1회', '한정'] as const;
export type Entry = {
  legacyId?: number;
  ended?: boolean;
  period?: string;
  name: string;
  image?: string;
  equal: boolean;
  rp?: number;
  rows: Row[];
};
export type Kind = 'box' | 'package';
export type Catalog = { entries: Entry[]; revision: number };
export const newRow = (): Row => ({ name: '', min: 1, max: 1, chance: 100 });
export const newEntry = (kind: Kind): Entry => ({
  name: '',
  equal: false,
  ...(kind === 'package' ? { rp: 0, period: periods[0] } : {}),
  rows: [newRow()],
});
export function chanceTotal(e: Entry) {
  return e.equal ? 100 : Number(e.rows.reduce((a, r) => a + r.chance, 0).toFixed(8));
}
export const chance = (e: Entry, r: Row) => (e.equal ? 100 / e.rows.length : r.chance);
export function estimate(e: Entry, values: number[], box: boolean) {
  const sum = e.rows.reduce(
    (a, r, i) => a + ((values[i] * (r.min + r.max)) / 2) * (box ? chance(e, r) : 100),
    0,
  );
  return Math.floor(sum / 100 + 1e-9);
}
export const isKind = (s: string): s is Kind => s === 'box' || s === 'package';
export const integer = (n: number, min = 1, max = 1000000) => Number.isSafeInteger(n) && n >= min && n <= max;
export function problem(e: Entry, box: boolean, allowEmptyPackage = false) {
  if (!box && !integer(e.rp!, 1, 100000000)) return '판매 가격을 1 RP 이상 입력하세요.';
  if (allowEmptyPackage && !box && !e.rows.length) return '';
  if (!e.rows.length || e.rows.length > 100) return '구성품을 1~100개 등록하세요.';
  for (const r of e.rows) {
    if (!integer(r.min) || !integer(r.max, r.min) || (!box && r.min !== r.max))
      return '수량은 1~1,000,000 사이의 정수로, 최대 수량은 최소 수량 이상으로 입력하세요.';
    if (box && !e.equal && (!Number.isFinite(r.chance) || r.chance < 0 || r.chance > 100))
      return '확률은 0~100% 사이로 입력하세요.';
  }
  if (box && chanceTotal(e) !== 100)
    return '확률 합계가 ' + chanceTotal(e) + '%입니다. 합계가 100%일 때 기댓값을 계산합니다.';
  return '';
}

export type ItemPrice = {
  id: number;
  name: string;
  weaponId: number | null;
  quote: string | null;
  date: string | null;
  valuation: string | null;
};
export type Prices = Record<number, ItemPrice>;
export function validRange(text: string) {
  const parts = text.split('~');
  const low = price(parts[0]),
    high = price(parts[1] ?? parts[0]);
  return parts.length <= 2 && low !== null && high !== null && low <= high;
}
export function defaultPrice(item?: ItemPrice, box = false) {
  if (!item) return '';
  if (item.valuation !== null) return item.valuation;
  if (!item.quote || !validRange(item.quote)) return '';
  const parts = item.quote.split('~');
  return parts[box ? 0 : parts.length - 1];
}
