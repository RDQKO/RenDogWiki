import type {
  Key,
  ReactNode,
} from 'react';

import type {
  WikiRefKind,
} from '@/components/wiki-render/types';

export type ReadRenderEnv = {
  commandText?: boolean;
  isMobile?: boolean;
  isDarkMode?: boolean;
  inDarkTableCell?: boolean;
  inTableCell?: boolean;
  inLinkBlockRow?: boolean;
  onWikiNavigate?: (href: string) => void;
};

export type HeadingCopyCtx = {
  targets: WeakMap<object, string>;
};

export type WikiRefHandlers = {
  readOnly?: boolean;
  onWikiRefClick?: (
    kind: WikiRefKind,
    id: number,
  ) => void | Promise<void>;
};

export type ReadRenderNode = (
  node: any,
  key?: Key,
  ctx?: HeadingCopyCtx,
  handlers?: WikiRefHandlers,
  env?: ReadRenderEnv,
) => ReactNode;