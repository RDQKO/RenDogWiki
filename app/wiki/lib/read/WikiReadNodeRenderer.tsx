import React from 'react';
import GuideReader, { GuideBody } from '@/components/wiki-render/GuideReader';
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
import { mergePriceRows } from '@/components/wiki-render/price-table/priceGroups';
import { Comparison, CommandText } from '@/components/wiki-render/GuideExtras';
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
      {env?.commandText && typeof node.text === 'string' && node.text.includes('/') ?
        <CommandText text={node.text}/> : String(node?.text ?? '')}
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

  const panelId = node.type === 'guide-tab' ? ctx?.targets.get(node) : undefined;

  // Table cells render descendants with their own table environment.
  const childNodes = node.type === 'guide-tab' || node.type === 'guide-step'
    ? mergePriceRows(node.children ?? []) : node.children;
  const children = ['table-cell','info-box','heading-one','heading-two','heading-three'].includes(node.type) ? null : childNodes?.map(
    (child: any, index: number) =>
      renderReadNode(
        child,
        key != null ? `${key}-${index}` : index,
        ctx,
        handlers,
        node.type === 'paragraph' ? {...env, commandText: true} : env,
      ),
  );

  switch (node.type) {
    case 'guide-tabs':
    case 'guide-steps':
      return <GuideReader key={key} group={node}
        renderCell={(cell, i) => renderReadNode(cell, i, undefined, handlers, env)}>
        {children}
      </GuideReader>;
    case 'guide-tab':
    case 'guide-step':
      return <GuideBody key={key} id={panelId} panel={node}>{children}</GuideBody>;
    case 'guide-comparison':
      return <Comparison key={key} value={node}/>;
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
      return <DividerReadAdapter key={key} node={node} />;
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
      return <ImageReadAdapter key={key} node={node} />;
    }

    case 'video': {
      return <VideoReadAdapter key={key} node={node} />;
    }

    case 'inline-image': {
      return <InlineImageReadAdapter key={key} node={node} />;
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
      return <PriceTableReadAdapter key={key} node={node} />;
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
