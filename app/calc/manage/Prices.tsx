'use client';
import { useState } from 'react';
import { price, validRange } from '../_lib/engine';
import { StoneInput } from '../_parts/shared';

type Item = {
  id: number;
  name: string;
  revision: number;
  linked: boolean;
  quote: string | null;
  candidate: string | null;
  date: string | null;
  valuation: string | null;
};
const url = '/calc/manage/prices';
export default function Prices() {
  const [items, load] = useState<Item[]>([]);
  const [selected, select] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, tell] = useState('');
  const [id, pick] = useState(0);
  const [value, edit] = useState('');
  const chosen = items.find((i) => i.id === id);
  const changes = items.filter((i) => i.linked && i.candidate !== i.quote);
  async function sync(mode?: 'wiki' | 'valuation') {
    if (busy) return;
    setBusy(true);
    tell('');
    try {
      const rows = mode === 'valuation' && chosen ? [chosen] : changes.filter((i) => selected.includes(i.id));
      const r = await fetch(
        url,
        mode
          ? {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                mode,
                changes: rows.map((i) => ({
                  id: i.id,
                  revision: i.revision,
                  value: mode === 'wiki' ? i.candidate : value.trim() || null,
                })),
              }),
            }
          : { cache: 'no-store' },
      );
      if (!r.ok)
        return tell(
          r.status === 409 ? '검수 중 가격이 변경됐습니다. 다시 조회하세요.' : '시세를 처리하지 못했습니다.',
        );
      const next: Item[] = await r.json();
      load(next);
      select([]);
      pick(0);
      edit('');
      if (mode) tell(rows.length + '건을 반영했습니다.');
    } catch {
      tell('처리 결과를 확인할 수 없습니다. 다시 조회하세요.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      className="rc-market rc-panel"
      onToggle={(e) => {
        if (e.currentTarget.open && !items.length) void sync();
      }}
    >
      <summary>시세 검수 · 평가액 관리</summary>
      <fieldset disabled={busy}>
        <div className="rc-line">
          <strong>변경된 시세 {changes.length}건</strong>
          <button className="rc-btn" onClick={() => sync()}>
            다시 조회
          </button>
        </div>
        {changes.map((i) => (
          <label className="rc-check" key={i.id}>
            <input
              type="checkbox"
              disabled={i.candidate !== null && !validRange(i.candidate)}
              checked={selected.includes(i.id)}
              onChange={(e) =>
                select(e.target.checked ? [...selected, i.id] : selected.filter((x) => x !== i.id))
              }
            />
            <span>
              {i.name} · {i.quote ?? '미등록'} → {i.candidate ?? '시세 없음'} {i.date}
              {i.valuation !== null ? ' (평가액 ' + i.valuation + ' 우선)' : ''}
            </span>
          </label>
        ))}
        {changes.length > 0 && (
          <button disabled={!selected.length} className="rc-btn" onClick={() => sync('wiki')}>
            선택한 {selected.length}건 반영
          </button>
        )}
        <label className="rc-field">
          아이템별 평가액
          <select
            value={id}
            onChange={(e) => {
              const key = Number(e.target.value);
              pick(key);
              edit(items.find((i) => i.id === key)?.valuation ?? '');
              tell('');
            }}
          >
            <option value={0}>아이템 선택</option>
            {items.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name} · {i.valuation !== null ? '평가액 ' + i.valuation : (i.quote ?? '미등록')}
              </option>
            ))}
          </select>
        </label>
        {chosen && (
          <>
            <div className="rc-line">
              <span>반영된 시세 {chosen.quote ?? '없음'}</span>
              <StoneInput label="관리자 평가액" value={value} set={edit} />
              <button
                disabled={
                  (value.trim() !== '' && price(value) === null) ||
                  (value.trim() || null) === chosen.valuation
                }
                className="rc-btn"
                onClick={() => sync('valuation')}
              >
                {value.trim() ? '평가액 저장' : '평가액 해제'}
              </button>
            </div>
            <p className="rc-note">
              평가액이 시세보다 우선합니다. 0은 무료로 계산하며, 평가액을 비우면 시세를 사용합니다.
            </p>
          </>
        )}
        <span role="status">{busy ? '처리 중…' : message}</span>
      </fieldset>
    </details>
  );
}
