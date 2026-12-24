// =============================================
// File: app/wiki/lib/extractHeadings.ts
// =============================================
/**
 * Descendant(슬레이트 문서 트리)에서 heading(제목) 노드만 추출
 * - heading 레벨/텍스트/아이콘/id 등 목차 데이터로 변환
 * - id 규칙은 텍스트 기반 슬러그로 통일
 * - icon은 항상 string으로 반환(없으면 빈 문자열)
 */

import { Descendant, Element as SlateElement, Node } from "slate";

export type Heading = {
  id: string;
  domId: string;
  occ: number;
  level: 1 | 2 | 3;
  text: string;
  icon: string; // ✅ 필수 string
};

function toHeadingIdFromText(text: string): string {
  // ❗ 한글 첫 글자를 잘라먹던 부분 수정
  //  - 예전: /^[^\w\s]|[\u{1F300}-\u{1F6FF}]/
  //    → \w 에 한글이 포함되지 않아 "강화석" → "화석"
  //
  //  - 지금: 이모지(1F300~1FAFF)만 지우고, 나머지 글자는 그대로 둠
  //    → "강화석" 그대로 유지
  const cleaned = text
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, "") // 이모지만 제거
    .trim();

  const slug =
    cleaned.toLowerCase().replace(/\s+/g, "-") ||
    `untitled-${Math.random().toString(36).slice(2, 6)}`;

  return `heading-${slug}`;
}

export function extractHeadings(value: Descendant[], targets?: WeakMap<object, string>): Heading[] {
  const result: Heading[] = [];
  let tab = 0;

  const counts = new Map<string, number>();

  const visit = (nodes: Descendant[]) => {
    for (const node of nodes) {
      if (!SlateElement.isElement(node)) continue;

      if (node.type === 'guide-tab') {
        const id = 'rd-tab-' + tab++;
        targets?.set(node, id);
        if (!node.originalHeading || node.children[0]?.type !== 'heading-two') result.push({ id, domId: id, occ: 0, level: 2, text: node.title || '탭', icon: node.icon || '' });
      }
      if (
        node.type === "heading-one" ||
        node.type === "heading-two" ||
        node.type === "heading-three"
      ) {
        const level: 1 | 2 | 3 =
          node.type === "heading-one"
            ? 1
            : node.type === "heading-two"
            ? 2
            : 3;

        const text = Node.string(node).trim();
        const id = toHeadingIdFromText(text);

        const occ = counts.get(id) ?? 0;
        counts.set(id, occ + 1);

        // ✅ DOM에 붙일 고유 id
        const domId = `${id}--${occ}`;

        targets?.set(node, domId);
        const icon = String((node as any).icon ?? ""); // ✅ 항상 string

        result.push({ id, domId, occ, level, text, icon });
      }

      if ((node as any).children) {
        visit((node as any).children as Descendant[]);
      }
    }
  };

  visit(value);
  return result;
}
