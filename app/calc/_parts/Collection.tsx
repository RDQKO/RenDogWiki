'use client';
import { useState } from 'react';
import {
  type Entry,
  type Prices,
  defaultPrice,
  compact,
  periods,
  problem,
  fixed,
  price,
  chance,
  estimate,
} from '../_lib/engine';
import { Panel, Select, StoneInput, Slot, Extra, Note, Result, Stat, fmt } from './shared';
export default function Collection({
  entries,
  box,
  prices,
}: {
  entries: Entry[];
  box: boolean;
  prices: Prices;
}) {
  const [period, filter] = useState(entries.some((e) => !e.ended) || !entries.length ? '전체' : '판매 종료');
  const active = entries.filter((e) => !e.ended);
  const ended = entries.filter((e) => e.ended);
  const visible =
    period === '판매 종료' ? ended : period === '전체' ? active : active.filter((e) => e.period === period);
  const [index, setIndex] = useState(0);
  const [costs, edit] = useState<Record<string, string>>({});
  const entry = visible[index];
  if (!entry) return <p>{box ? '등록된 상자가 없습니다.' : '등록된 패키지가 없습니다.'}</p>;
  const { rows } = entry;
  const names = visible.map((e) => e.name);
  const pending = !box && !rows.length;
  const error = problem(entry, box);
  const items = rows.map((r) => (r.itemId ? prices[r.itemId] : undefined));
  const input = (i: number) => costs[i] ?? defaultPrice(items[i], box);
  const values = rows.map((r, i) => fixed(r.name) ?? price(input(i)));
  const total = !error && values.every((v) => v !== null) ? estimate(entry, values as number[], box) : null;
  return (
    <div className="rc-grid">
      <Panel
        title={box ? '개봉 보상' : '패키지 구성'}
        action={<Slot name={entry.name} url={entry.image} />}
      >
        {!box && entries.length > 0 && (
          <Select
            label="구매 구분"
            options={[
              ...(active.length ? ['전체'] : []),
              ...periods.filter((p) => active.some((e) => e.period === p)),
              ...(ended.length ? ['판매 종료'] : []),
            ]}
            value={period}
            onChange={(s) => {
              filter(s);
              setIndex(0);
              edit({});
            }}
          />
        )}
        <Select
          label={box ? '상자·주머니' : '패키지'}
          options={names}
          value={entry.name}
          onChange={(s) => {
            setIndex(names.indexOf(s));
            edit({});
          }}
        />
        {!box && <Stat name={entry.period + ' · 판매 가격'} value={fmt(entry.rp!) + ' RP'} />}
        {!pending && <Note />}
        {rows.map((r, i) => {
          const auto = fixed(r.name) !== null;
          return (
            <div key={i} className="rc-row">
              <span>
                <Slot name={r.name} url={r.image} count={r.min === r.max ? r.min : r.min + '~' + r.max} />
                <span>
                  {r.name}
                  {box && <small>{fmt(chance(entry, r))}%</small>}
                </span>
              </span>
              <StoneInput
                label={(r.name || '구성품') + ' 단가 ' + (i + 1)}
                value={auto ? compact(fixed(r.name)!) : input(i)}
                readOnly={auto}
                set={(v) => edit({ ...costs, [i]: v })}
              />
            </div>
          );
        })}
      </Panel>
      <Result
        total={total}
        label={box ? '개봉 1회 기댓값' : '구성품 총가치'}
        why={
          pending
            ? '구성품 검수 중'
            : error || '미입력 또는 잘못된 단가 ' + values.filter((v) => v === null).length + '개'
        }
      >
        {!box && !pending && (
          <Extra
            name="1,000 RP당 효율"
            total={total === null ? null : Math.floor((total * 1000) / entry.rp!)}
          />
        )}
        {box && (
          <p className="rc-note">수량 범위의 평균과 보상 확률을 곱해 합산한 뒤 소수점을 버립니다.</p>
        )}
      </Result>
    </div>
  );
}
