import { Node } from 'slate';
import type { GuidePanel, PriceTableCardItem, TableRowElement } from '@/types/slate';

const normalize = (value: string) => value.normalize('NFKC').toLowerCase().replace(/\s/g, '');
type RowMatch = { panel: number; row: TableRowElement };
type TableMatches = { header: TableRowElement; rows: RowMatch[] };

// Keep the original Slate nodes. Search results can then render links, item icons,
// prices, colors and emphasis in the same way as the unfiltered document.
export function searchGuides(panels: GuidePanel[], query: string) {
  const term = normalize(query);
  const tables = new Map<string, TableMatches>();
  const prices = new Map<number, PriceTableCardItem[]>();
  const whole = new Set<number>();
  let count = 0;
  if (term) panels.forEach((panel, index) => {
    const matches = (value?: string) => !!value && normalize(value).includes(term);
    const before = count;
    let includePanel = matches(panel.title);
    const visit = (node: Node) => {
      if (!('type' in node)) return;
      if (node.type === 'table') {
        const [header, ...body] = node.children;
        if (!header) return;
        const hits = body.filter(row => row.children.some(cell => matches(Node.string(cell))));
        // A merged cell may depend on a row outside the match. Never show it
        // under the wrong column, or lose the surrounding context.
        if (!body.length || node.children.some(row => row.children.some(c => (c.rowspan ?? 1) > 1))) {
          if (hits.length || header.children.some(cell => matches(Node.string(cell)))) includePanel = true;
          return;
        }
        if (!hits.length) return;
        const schema = JSON.stringify(header.children.map(c => [normalize(Node.string(c)), c.colspan ?? 1]));
        const section: TableMatches = tables.get(schema) ?? { header, rows: [] };
        hits.forEach(row => section.rows.push({ panel: index, row }));
        tables.set(schema, section);
        count += hits.length;
      } else if (node.type === 'price-table-card') {
        const items = node.items.filter(item => matches(item.name) || matches(item.name_key));
        if (items.length) {
          prices.set(index, [...(prices.get(index) ?? []), ...items]);
          count += items.length;
        }
      } else {
        if ('title' in node && typeof node.title === 'string' && matches(node.title)) includePanel = true;
        if ('name' in node && typeof node.name === 'string' && matches(node.name)) includePanel = true;
        if (node.type === 'guide-comparison' && node.items.some(item => matches(item.label) || matches(item.value))) includePanel = true;
        if (node.type === 'banner-card-row' && node.cards.some(card => matches(card.title) || matches(card.subtitle))) includePanel = true;
        if (node.type === 'paragraph' || node.type === 'info-box' || node.type === 'link-block' || node.type.startsWith('heading-')) {
          if (matches(Node.string(node))) includePanel = true;
        } else node.children.forEach(visit);
      }
    };
    panel.children.forEach(visit);
    if (includePanel && count === before) {
      whole.add(index);
      count++;
    }
  });
  return { tables: [...tables.values()], prices: [...prices.entries()], whole, count };
}
