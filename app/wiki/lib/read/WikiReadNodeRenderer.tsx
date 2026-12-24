import React from 'react';
import GuideReader from '@/components/wiki-render/GuideReader';
import BannerCardRow from '@/components/wiki-render/banner/BannerCardRow';
import CollapsibleBlock from '@/components/wiki-render/collapsible/CollapsibleBlock';
import { Text } from 'slate';

import {
  LeafRenderer,
} from '@/components/wiki-render';

import {
  DividerReadAdapter,
  InfoBoxReadAdapter,
  ParagraphReadAdapter,
} from './BasicBlockReadAdapters';
import FootnoteReadAdapter from './FootnoteReadAdapter';
import HeadingReadAdapter from './HeadingReadAdapter';
import {
  InlineImageReadAdapter,
  InlineMarkReadAdapter,
  WikiRefReadAdapter,
} from './InlineReadAdapters';
import InlineLinkReadAdapter from './InlineLinkReadAdapter';
import {
  LinkBlockReadAdapter,
  LinkBlockRowReadAdapter,
} from './LinkBlockReadAdapter';
import {
  ImageReadAdapter,
  VideoReadAdapter,
} from './MediaReadAdapter';
import PriceTableReadAdapter from './PriceTableReadAdapter';
import {
  TableCellReadAdapter,
  TableReadAdapter,
  TableRowReadAdapter,
} from './TableReadAdapter';
import type {
  HeadingCopyCtx,
  ReadRenderEnv,
  WikiRefHandlers,
} from './types';
import WeaponCardReadAdapter from './weapon/WeaponCardReadAdapter';

function renderReadLeaf(
  node: any,
  key?: React.Key,
  env?: ReadRenderEnv,
) {
  return (
    <LeafRenderer
      key={key}
      mode="read"
      leaf={node}
      env={env}
    >
      {String(node?.text ?? '')}
    </LeafRenderer>
  );
}

export function renderReadNode(
  node: any,
  key?: React.Key,
  ctx?: HeadingCopyCtx,
  handlers?: WikiRefHandlers,
  env?: ReadRenderEnv,
): React.ReactNode {
  if (Text.isText(node)) {
    return renderReadLeaf(node, key, env);
  }

  // Count before recursion so nested tabs follow extractHeadings' document order.
  let panelId: string | undefined;
  if (node.type === 'guide-tab' && ctx) {
    const occurrences = ctx.headingOccRef.current;
    const ordinal = occurrences.get('rd-tab') ?? 0;
    occurrences.set('rd-tab', ordinal + 1);
    panelId = 'rd-tab-' + ordinal;
  }

  // Table cells render descendants with their own table environment.
  const children = node.type === 'table-cell' ? null : node.children?.map(
    (child: any, index: number) =>
      renderReadNode(
        child,
        key != null ? `${key}-${index}` : index,
        ctx,
        handlers,
        env,
      ),
  );

  switch (node.type) {
    case 'guide-tabs':
    case 'guide-steps':
      return <GuideReader key={key} group={node}>{children}</GuideReader>;
    case 'guide-tab':
    case 'guide-step':
      return <div key={key} id={panelId} className="rd-guide-body">{children}</div>;
    case 'banner-card-row':
      return <BannerCardRow key={key} value={node} onWikiNavigate={env?.onWikiNavigate} />;
    case 'collapsible':
      return <CollapsibleBlock key={key} title={node.title} defaultOpen={node.defaultOpen !== false}>{children}</CollapsibleBlock>;
    case 'paragraph': {
      return (
        <ParagraphReadAdapter key={key}
          node={node}
          env={env}
        >
          {children}
        </ParagraphReadAdapter>
      );
    }

    case 'heading-one':
    case 'heading-two':
    case 'heading-three': {
      return (
        <HeadingReadAdapter key={key}
          node={node}
          keyProp={key}
          ctx={ctx}
          handlers={handlers}
          env={env}
          renderNode={renderReadNode}
        />
      );
    }

    case 'link': {
      return (
        <InlineLinkReadAdapter key={key}
          node={node}
          onWikiNavigate={env?.onWikiNavigate}
        >
          {children}
        </InlineLinkReadAdapter>
      );
    }

    case 'divider': {
      return <DividerReadAdapter node={node} />;
    }

    case 'link-block': {
      return (
        <LinkBlockReadAdapter key={key}
          node={node}
          env={env}
        >
          {children}
        </LinkBlockReadAdapter>
      );
    }

    case 'link-block-row': {
      return (
        <LinkBlockRowReadAdapter key={key}
          node={node}
          keyProp={key}
          ctx={ctx}
          handlers={handlers}
          env={env}
          renderNode={renderReadNode}
        />
      );
    }

    case 'info-box': {
      return (
        <InfoBoxReadAdapter key={key}
          node={node}
          keyProp={key}
          ctx={ctx}
          handlers={handlers}
          env={env}
          renderNode={renderReadNode}
        />
      );
    }

    case 'image': {
      return <ImageReadAdapter node={node} />;
    }

    case 'video': {
      return <VideoReadAdapter node={node} />;
    }

    case 'inline-image': {
      return <InlineImageReadAdapter node={node} />;
    }

    case 'inline-mark': {
      return (
        <InlineMarkReadAdapter key={key} node={node}>
          {children}
        </InlineMarkReadAdapter>
      );
    }

    case 'footnote': {
      return (
        <FootnoteReadAdapter key={key}
          node={node}
        />
      );
    }

    case 'price-table-card': {
      return <PriceTableReadAdapter node={node} />;
    }

    case 'weapon-card': {
      return (
        <WeaponCardReadAdapter
          key={key}
          keyProp={key}
          node={node}
          isDarkMode={env?.isDarkMode}
          isMobile={env?.isMobile}
        />
      );
    }

    case 'table': {
      return (
        <TableReadAdapter key={key} node={node}>
          {children}
        </TableReadAdapter>
      );
    }

    case 'table-row': {
      return (
        <TableRowReadAdapter key={key}>
          {children}
        </TableRowReadAdapter>
      );
    }

    case 'table-cell': {
      return (
        <TableCellReadAdapter key={key}
          node={node}
          keyProp={key}
          ctx={ctx}
          handlers={handlers}
          env={env}
          renderNode={renderReadNode}
        />
      );
    }

    case 'wiki-ref': {
      return (
        <WikiRefReadAdapter key={key}
          node={node}
          handlers={handlers}
        >
          {children}
        </WikiRefReadAdapter>
      );
    }

    default: {
      return <div key={key}>{children}</div>;
    }
  }
}
