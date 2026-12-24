import type { Descendant } from 'slate';

// Search sections follow headings inside collapsible regions in document order.
export function* flattenCollapsibleBlocks(nodes: Descendant[]): Generator<Descendant> {
  for (const node of nodes) {
    if ('type' in node && node.type === 'guide-comparison') {
      yield {type: 'paragraph', children: [{text: node.items.map(item => item.label + ' ' + item.value).join(' ')}]};
    } else if ('type' in node && (node.type === 'guide-tabs' || node.type === 'guide-steps')) {
      yield* flattenCollapsibleBlocks(node.children);
    } else if ('type' in node && (node.type === 'guide-step' || node.type === 'guide-tab')) {
      if (!node.originalHeading || node.children[0]?.type !== 'heading-two') yield { type: node.type === 'guide-tab' ? 'heading-two' : 'paragraph', children: [{ text: node.title }] };
      yield* flattenCollapsibleBlocks(node.children);
    } else if ('type' in node && node.type === 'collapsible') {
      yield { type: 'paragraph', children: [{ text: String(node.title ?? '').trim() || '제목' }] };
      yield* flattenCollapsibleBlocks(node.children);
    } else {
      yield node;
    }
  }
}

export function revealCollapsedAncestors(target: HTMLElement) {
  let parent: HTMLElement | null = target;
  while (parent) {
    if (parent.dataset?.guidePanel !== undefined) {
      parent.dispatchEvent(new CustomEvent('rdwiki:open-panel', { bubbles: true }));
    }
    if (parent.tagName === 'DETAILS') (parent as HTMLDetailsElement).open = true;
    parent = parent.parentElement;
  }
}
