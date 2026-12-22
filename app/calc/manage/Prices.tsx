'use client';
import { useState } from 'react';
import { price } from '../_lib/engine';
import { StoneInput } from '../_parts/shared';

type Item = {
  id: number;
  name: string;
  revision: number;
  linked: boolean;
  quote: string | null;
  valuation: string | null;
};
const url = '/calc/manage/prices';
export default function Prices() {
  const [items, load] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, tell] = useState('');
  const [id, pick] = useState(0);
  const [value, edit] = useState('');
  const chosen = items.find((i) => i.id === id);
  async function sync(mode?: 'valuation') {
    if (busy) return;
    setBusy(true);
    tell('');
    try {
      const rows = mode === 'valuation' && chosen ? [chosen] : [];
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
                  value: value.trim() || null,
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
      <summary>아이템 평가액 관리</summary>
      <fieldset disabled={busy}>
        <div className="rc-line">
          <strong>위키 시세 자동 연동</strong>
          <button className="rc-btn" onClick={() => sync()}>
            다시 조회
          </button>
        </div>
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
              <span>위키 시세 {chosen.quote ?? '없음'}</span>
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
              거래 상태별 가격이나 시세가 없는 아이템의 평가액을 지정할 수 있습니다. 0은 무료로 계산하며,
              평가액을 비우면 시세를 사용합니다.
            </p>
          </>
        )}
        <span role="status">{busy ? '처리 중…' : message}</span>
      </fieldset>
    </details>
  );
}
