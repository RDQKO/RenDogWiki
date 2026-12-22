'use client';
import { useState } from 'react';
import {
  type Entry,
  type Prices,
  defaultPrice,
  periods,
  problem,
  fixed,
  price,
  chance,
  newEntry,
  newRow,
  estimate,
} from '../_lib/engine';
import { Panel, PriceDate, Select, StoneInput, Slot, Extra, Note, Result, Stat, Num, fmt } from './shared';
export default function Collection({
  entries,
  box,
  prices,
}: {
  entries: Entry[];
  box: boolean;
  prices: Prices;
}) {
  const [period, filter] = useState('전체');
  const active = entries.filter((e) => !e.ended);
  const ended = entries.filter((e) => e.ended);
  const visible =
    period === '판매 종료' ? ended : period === '전체' ? active : active.filter((e) => e.period === period);
  const [custom, change] = useState(newEntry('package'));
  const [index, setIndex] = useState(box ? 0 : active.findIndex((e) => e.rows.length > 0));
  const [costs, edit] = useState<Record<string, string>>({});
  const manual = index === -1;
  const entry = manual ? custom : visible[index];
  if (!entry) return <p>등록된 상자가 없습니다.</p>;
  const { rows } = entry;
  const names = visible.map((e) => e.name);
  if (!box) names.unshift('직접 구성');
  const pending = !box && !manual && !rows.length;
  const error = problem(entry, box);
  const items = rows.map((r) => (r.itemId ? prices[r.itemId] : undefined));
  const input = (i: number) => costs[i] ?? defaultPrice(items[i], box);
  const values = rows.map((r, i) => fixed(r.name) ?? price(input(i)));
  const total = !error && values.every((v) => v !== null) ? estimate(entry, values as number[], box) : null;
  const update = (i: number, p: Partial<(typeof rows)[number]>) =>
    change({ ...custom, rows: rows.map((r, j) => (i === j ? { ...r, ...p } : r)) });
  return (
    <div className="rc-grid">
      <Panel
        title={box ? '개봉 보상' : '패키지 구성'}
        action={manual ? undefined : <Slot name={entry.name} url={entry.image} />}
      >
        {!box && entries.length > 0 && (
          <Select
            label="구매 구분"
            options={[
              '전체',
              ...periods.filter((p) => active.some((e) => e.period === p)),
              ...(ended.length ? ['판매 종료'] : []),
            ]}
            value={period}
            onChange={(s) => {
              filter(s);
              setIndex(s === '전체' && !active.length ? -1 : 0);
              edit({});
            }}
          />
        )}
        <Select
          label={box ? '상자·주머니' : '패키지'}
          options={names}
          value={manual ? '직접 구성' : entry.name}
          onChange={(s) => {
            setIndex(names.indexOf(s) - (box ? 0 : 1));
            edit({});
          }}
        />
        {manual ? (
          <label className="rc-field">
            판매 가격 (RP)
            <Num
              label="판매 가격"
              n={custom.rp || NaN}
              max={100000000}
              set={(rp) => change({ ...custom, rp })}
            />
          </label>
        ) : (
          !box && <Stat name={entry.period + ' · 판매 가격'} value={fmt(entry.rp!) + ' RP'} />
        )}
        {manual ? (
          <div className="rc-row rc-custom rc-columns">
            <span>구성품</span>
            <span>수량</span>
            <span>개당 가격</span>
          </div>
        ) : (
          !pending && <Note />
        )}
        {rows.map((r, i) => {
          const auto = fixed(r.name) !== null;
          return (
            <div key={i} className={'rc-row ' + (manual ? 'rc-custom' : '')}>
              {manual ? (
                <>
                  <input
                    aria-label={'구성품 ' + (i + 1)}
                    value={r.name}
                    onChange={(e) => update(i, { name: e.target.value })}
                  />
                  <Num n={r.min} label={'수량 ' + (i + 1)} set={(v) => update(i, { min: v, max: v })} />
                </>
              ) : (
                <span>
                  <Slot name={r.name} url={r.image} count={r.min === r.max ? r.min : r.min + '~' + r.max} />
                  <span>
                    {r.name}
                    {!auto && <PriceDate item={items[i]} edited={i in costs} />}
                    {box && (
                      <small>
                        {entry.equal ? '균등 · ' : ''}
                        {fmt(chance(entry, r))}%
                      </small>
                    )}
                  </span>
                </span>
              )}
              {auto ? (
                <small>자동 환산</small>
              ) : (
                <StoneInput
                  label={(r.name || '구성품') + ' 단가 ' + (i + 1)}
                  value={input(i)}
                  set={(v) => edit({ ...costs, [i]: v })}
                />
              )}
              {manual && (
                <button
                  aria-label={'구성품 삭제 ' + (i + 1)}
                  disabled={rows.length === 1}
                  onClick={() => {
                    change({ ...custom, rows: rows.filter((_, j) => i !== j) });
                    edit(
                      Object.fromEntries(
                        rows
                          .map((_, j) => costs[j])
                          .filter((_, j) => i !== j)
                          .map((v, j) => [j, v]),
                      ),
                    );
                  }}
                >
                  ×
                </button>
              )}
            </div>
          );
        })}
        {manual && (
          <button
            className="rc-btn"
            disabled={rows.length >= 100}
            onClick={() => change({ ...custom, rows: [...rows, newRow()] })}
          >
            ＋ 구성품 추가
          </button>
        )}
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
        {(box || manual) && (
          <p className="rc-note">
            {box
              ? '수량 범위의 평균과 보상 확률을 곱해 합산한 뒤 소수점을 버립니다.'
              : '직접 구성한 패키지는 현재 화면에서만 사용합니다.'}
          </p>
        )}
      </Result>
    </div>
  );
}
