import React from 'react';

import type { WikiRenderMode } from '../types';

type ParagraphBlockProps = {
  mode: WikiRenderMode;
  textAlign?: string | null;
  indentLine?: boolean;
  indentClassName?: string;
  attributes?: React.HTMLAttributes<HTMLParagraphElement>;
  children?: React.ReactNode;

  /**
   * 문서 렌더러에서 이미 계산해서 넘길 수 있는 텍스트.
   * 없으면 children에서 최대한 추출한다.
   */
  plainText?: string;

  /**
   * 문서 렌더러에서 빈 문단 여부를 직접 넘길 수 있음.
   */
  isEmpty?: boolean;

  /**
   * 모바일 표 셀 안 문단이면 글자/줄간격을 줄인다.
   */
  isMobileTableText?: boolean;
};

function textFromReact(
  node: React.ReactNode,
): string {
  if (
    node == null ||
    typeof node === 'boolean'
  ) {
    return '';
  }

  if (
    typeof node === 'string' ||
    typeof node === 'number'
  ) {
    return String(node);
  }

  if (Array.isArray(node)) {
    return node
      .map(textFromReact)
      .join('');
  }

  if (React.isValidElement(node)) {
    return textFromReact(
      (
        node.props as {
          children?: React.ReactNode;
        }
      ).children,
    );
  }

  return '';
}

const BODY_FONT_PX = 18;

function normalizeTextAlign(
  textAlign?: string | null,
): React.CSSProperties['textAlign'] {
  if (textAlign === 'center') {
    return 'center';
  }

  if (textAlign === 'right') {
    return 'right';
  }

  return 'left';
}

export default function ParagraphBlock({
  mode,
  textAlign,
  indentLine,
  indentClassName,
  attributes,
  children,
  plainText:
    plainTextProp,
  isEmpty:
    isEmptyProp,
  isMobileTableText,
}: ParagraphBlockProps) {
  const normalizedAlign =
    normalizeTextAlign(
      textAlign,
    );

  /**
   * 에디터 모드:
   * 원본 Element.tsx처럼 paragraph 자체 디자인을 새로 만들지 않는다.
   * Slate attributes + textAlign + indent-line class만 유지한다.
   */
  if (mode === 'edit') {
    const className = [
      attributes?.className ||
        '',
      indentLine
        ? 'indent-line'
        : '',
      indentLine
        ? indentClassName ||
          ''
        : '',
    ]
      .filter(Boolean)
      .join(' ')
      .trim();

    const isStart =
      indentClassName?.includes(
        'start',
      );

    const isEnd =
      indentClassName?.includes(
        'end',
      );

    return (
      <p
        {...attributes}
        className={
          className ||
          undefined
        }
        style={{
          ...(
            attributes?.style ||
            {}
          ),
          textAlign:
            normalizedAlign,
          ...(indentLine
            ? {
                borderLeft:
                  '2px solid var(--border-strong)',
                paddingLeft: 16,
                marginTop:
                  isStart
                    ? 12
                    : 0,
                marginBottom:
                  isEnd
                    ? 12
                    : 0,
                color:
                  'inherit',
              }
            : null),
        }}
      >
        {children}
      </p>
    );
  }

  /**
   * 문서 렌더 모드:
   * 원본 WikiReadRenderer.tsx의 paragraph case 기준.
   */
  const plainText = (
    plainTextProp ??
    textFromReact(children)
  )
    .replace(
      /\u200B/g,
      '',
    )
    .trim();

  const isEmpty =
    typeof isEmptyProp ===
    'boolean'
      ? isEmptyProp
      : plainText.length === 0;

  const mobileTable =
    Boolean(
      isMobileTableText,
    );

  /*
   * 문단 길이에 따라 글자를 줄이면 긴 설명일수록 읽기 어려워지고
   * 같은 문서 안에서 문단마다 크기가 달라 보인다.
   * 본문은 한 가지 크기로 고정하고, 작성자가 지정한 글자 크기만 따로 반영한다.
   */
  const paragraphFontPx =
    mobileTable
      ? 13
      : BODY_FONT_PX;

  const readStyle:
    React.CSSProperties = {
    ...(
      attributes?.style ||
      {}
    ),
    textAlign:
      normalizedAlign,
    margin: 0,
    lineHeight:
      mobileTable
        ? 1.45
        : 1.6,
    minHeight:
      isEmpty
        ? mobileTable
          ? '1.45em'
          : '1.6em'
        : undefined,
    fontSize:
      `${paragraphFontPx}px`,

    /*
     * 본문 전체를 700으로 두면 강조(굵게)와 일반 문장이 구분되지 않고
     * 긴 문서에서 화면이 무거워진다. 본문은 500, 표 셀은 같은 굵기로 두고
     * strong 요소는 브라우저의 bolder 규칙으로 한 단계 더 굵게 보인다.
     */
    fontWeight: 500,
    letterSpacing:
      mobileTable
        ? '-0.008em'
        : '-0.012em',

    whiteSpace:
      'pre-wrap',
    color:
      'var(--foreground)',
  };

  if (indentLine) {
    readStyle.borderLeft =
      '2px solid var(--border-strong)';

    readStyle.paddingLeft =
      16;
  }

  return (
    <p
      {...attributes}
      className={
        attributes?.className
      }
      data-wiki-text="body"
      data-wiki-empty={isEmpty ? 'true' : undefined}
      data-wiki-align={normalizedAlign !== 'left' ? normalizedAlign : undefined}
      style={readStyle}
    >
      {children}
    </p>
  );
}
