'use client';

import React from 'react';

import PriceListRenderer from '@/components/wiki-render/price-table/PriceListRenderer';
import type {
  PriceTableRawItem,
} from '@/components/wiki-render/price-table/types';

type PriceTableReadAdapterProps = {
  node: any;
};

function getPriceTableItems(
  node: any,
): PriceTableRawItem[] {
  return Array.isArray(node?.items)
    ? node.items
    : [];
}

/* 읽기 화면은 비교하기 쉬운 목록형으로 보여준다(편집 화면은 카드형 유지). */
export default function PriceTableReadAdapter({
  node,
}: PriceTableReadAdapterProps) {
  const items = React.useMemo(
    () => getPriceTableItems(node),
    [node],
  );

  if (items.length === 0) {
    return null;
  }

  return <PriceListRenderer items={items} />;
}
