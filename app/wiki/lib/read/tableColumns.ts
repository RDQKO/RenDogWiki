/**
 * 읽기 화면 표 보조 정보.
 * - 숫자 열: 머리행을 뺀 모든 칸이 숫자(단위·범위 포함)인 열은 오른쪽 정렬해 자릿수를 맞춘다.
 * - 열 개수: 모바일에서 넓은 표를 가로 스크롤 + 첫 열 고정으로 보여줄지 정한다.
 * 병합된 칸이 있는 표는 열 위치가 어긋날 수 있어 숫자 열 판단을 하지 않는다.
 */

const UNIT = '(?:%|초|칸|개|원|만|억|천|레벨|lv|명|회|분|시간|배|일|골드|g|p|점|스택|틱)';
const NUM = '[+\\-−]?\\d[\\d,]*(?:\\.\\d+)?\\s*(?:만|억|천)?';
const NUMERIC_CELL = new RegExp(`^${NUM}(?:\\s*[/~]\\s*${NUM})*\\s*${UNIT}?$`, 'i');

function textOf(node: any): string {
  if (!node) return '';
  if (typeof node.text === 'string') return node.text;
  if (Array.isArray(node.children)) {
    return node.children.map(textOf).join(node.type === 'table-cell' ? ' ' : '');
  }
  return '';
}

export function isNumericCellText(value: string) {
  const text = value.replace(/\s+/g, ' ').trim();
  return text.length > 0 && text.length <= 24 && NUMERIC_CELL.test(text);
}

export function annotateReadTable(node: any) {
  const rows: any[] = Array.isArray(node?.children) ? node.children : [];
  if (rows.length === 0) return node;

  const columnCount = Math.max(
    ...rows.map((row) => (Array.isArray(row?.children) ? row.children.length : 0)),
  );

  const hasMerge = rows.some((row) =>
    (row?.children ?? []).some(
      (cell: any) => Number(cell?.colspan) > 1 || Number(cell?.rowspan) > 1,
    ),
  );

  const numericColumns = new Set<number>();

  if (!hasMerge && rows.length >= 2) {
    for (let col = 0; col < columnCount; col += 1) {
      let filled = 0;
      let numeric = true;

      for (let r = 1; r < rows.length; r += 1) {
        const text = textOf(rows[r]?.children?.[col]).trim();
        if (!text || text === '-') continue;
        filled += 1;
        if (!isNumericCellText(text)) {
          numeric = false;
          break;
        }
      }

      if (numeric && filled > 0) numericColumns.add(col);
    }
  }

  return {
    ...node,
    __columnCount: columnCount,
    children: rows.map((row, rowIndex) => ({
      ...row,
      children: (row?.children ?? []).map((cell: any, col: number) =>
        numericColumns.has(col)
          ? { ...cell, __numeric: true, __header: rowIndex === 0 }
          : cell,
      ),
    })),
  };
}
