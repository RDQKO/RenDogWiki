'use client';

import React from 'react';
import { ReactEditor } from 'slate-react';
import { Editor, Element as SlateElement } from 'slate';

export function usePriceTableBlockGuard(editor: Editor) {
  React.useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key !== 'Backspace' || (event.target as HTMLElement | null)?.closest?.('input, textarea, [role=dialog]')) return;
      const { selection } = editor;

      if (!selection || !ReactEditor.isFocused(editor)) return;

      try {
        const [node] = Editor.node(editor, selection, { depth: 1 });

        if (
          SlateElement.isElement(node) &&
          node.type === 'price-table-card'
        ) {
          event.preventDefault();
        }
      } catch {
        // DOM 선택과 Slate 문서가 갱신되는 순간의 오래된 경로는 무시한다.
      }
    };

    window.addEventListener('keydown', handler, true);

    return () => {
      window.removeEventListener('keydown', handler, true);
    };
  }, [editor]);
}
