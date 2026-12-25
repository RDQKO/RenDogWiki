import type { Heading } from '@/wiki/lib/extractHeadings';

// Only the section name is stored by the revision API (up to 200 UTF-16 units).
// Keep a distinct ID for each occurrence, even for tabs and repeated subheadings.
export function revisionSections(headings: Heading[]) {
  const counts = new Map<string, number>();
  const names = headings.map((h) => h.text.trim() || '제목 없음');
  for (const name of names) counts.set(name, (counts.get(name) || 0) + 1);
  const seen = new Map<string, number>();
  return headings.map(({ domId, level, icon }, i) => {
    const name = names[i];
    const occurrence = (seen.get(name) || 0) + 1;
    seen.set(name, occurrence);
    const repeated = counts.get(name)! > 1 || name === '문서 전체';
    const suffix = repeated ? ` (${occurrence})` : '';
    const label = name + suffix;
    const section = label.length <= 200 ? label
      : name.slice(0, 184).replace(/[\uD800-\uDBFF]$/, '') + `… (목차 ${i + 1})`;
    return { value: domId, label, level, icon, section };
  });
}
