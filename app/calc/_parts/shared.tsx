'use client';
import { useEffect, useState, type ReactNode } from 'react';
import ManagedImage from '@/components/common/ManagedImage';
import { cdn } from '@lib/cdn';
import assets from '../_lib/images.json';
import { compact, price, split, levels } from '../_lib/engine';
const icons: Record<string, string> = assets;
export function Icon({ name, url }: { name: string; url?: string }) {
  const key = icons[name.replace(/^\[봉인\][ _]*/, '').replace(/[ _\[\]]/g, '')];
  const src = url || (key ? 'https://rdwiki.s3.ap-southeast-2.amazonaws.com/' + key : '');
  const [error, setError] = useState('');
  return src && error !== src ? (
    <ManagedImage src={cdn(src)} onError={() => setError(src)} alt="" className="rc-icon" loading="lazy" />
  ) : null;
}
export function Panel({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="rc-panel">
      <div className="rc-line">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
export const fmt = (n: number) => n.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
export function Result({
  total,
  label = '합계',
  children,
  why,
  detail = false,
}: {
  total: number | null;
  label?: string;
  children?: ReactNode;
  why?: string;
  detail?: boolean;
}) {
  const [copy, setCopy] = useState('');
  const ok = total !== null && Number.isSafeInteger(total) && total >= 0;
  const value = ok ? compact(total) : '';
  useEffect(() => {
    if (copy) {
      const timer = setTimeout(() => setCopy(''), 1700);
      return () => clearTimeout(timer);
    }
  }, [copy]);
  return (
    <aside className="rc-result">
      <Panel
        title={label}
        action={
          <button
            className="rc-btn"
            disabled={!ok}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(value);
                setCopy('복사됨');
              } catch {
                setCopy('직접 복사');
              }
            }}
          >
            {copy || '복사'}
          </button>
        }
      >
        <div className="rc-number" aria-live="polite">
          <strong>{value || '—'}</strong>
          <p>
            {ok
              ? '1강 강화석 ' + fmt(total) + '개'
              : why || (total === null ? '필요한 값을 모두 입력하세요.' : '계산 범위를 확인하세요.')}
          </p>
        </div>
        {detail &&
          ok &&
          split(total).map((n, i) =>
            n > 0 ? <Stat key={i} name={levels[i] + '강 강화석'} icon value={fmt(n) + '개'} /> : null,
          )}
        {children}
      </Panel>
    </aside>
  );
}
export function Stat({ name, value, icon = false }: { name: string; value: ReactNode; icon?: boolean }) {
  return (
    <div className="rc-line rc-stat">
      <span>
        {icon && <Icon name={name} />}
        {name}
      </span>
      <b>{value}</b>
    </div>
  );
}
export function Select({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly string[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="rc-field">
      {label}
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((s, i) => (
          <option key={i}>{s}</option>
        ))}
      </select>
    </label>
  );
}
export function Num({
  label,
  n,
  set,
  min = 1,
  max = 1000000,
  step = 1,
}: {
  label: string;
  n: number;
  set: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <input
      type="number"
      inputMode={step === 1 ? 'numeric' : 'decimal'}
      min={min}
      max={max}
      step={step}
      value={Number.isFinite(n) ? n : ''}
      aria-label={label}
      onChange={(e) => set(e.target.valueAsNumber)}
    />
  );
}
export function StoneInput({
  label,
  value,
  set,
  placeholder = '단가',
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <input
      aria-label={label}
      autoComplete="off"
      inputMode="text"
      placeholder={placeholder}
      maxLength={36}
      value={value}
      aria-invalid={!!value && price(value) === null}
      onChange={(e) => set(e.target.value)}
    />
  );
}
export function Note() {
  return (
    <p className="rc-note">
      강화석 단가를 직접 입력하세요. 7강 1개와 6강 2개는 <b>7162</b>, 비용이 없으면 <b>0</b>입니다.
    </p>
  );
}
export function Data<T>({ kind, children }: { kind: string; children: (data: T) => ReactNode }) {
  const [state, set] = useState<{ data: T; fallback: boolean } | null>(null);
  const [failed, fail] = useState(false);
  const [tick, retry] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    fetch('/calc/data/' + kind, { signal: c.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((v) => {
        if (!c.signal.aborted) set(v);
      })
      .catch(() => {
        if (!c.signal.aborted) fail(true);
      });
    return () => c.abort();
  }, [kind, tick]);
  if (failed)
    return (
      <p>
        정보를 불러오지 못했습니다.{' '}
        <button
          className="rc-btn"
          onClick={() => {
            fail(false);
            retry(tick + 1);
          }}
        >
          다시 시도
        </button>
      </p>
    );
  return state ? (
    <>
      {state.fallback && <p className="rc-error">최신 정보를 가져오지 못해 기본 자료를 표시합니다.</p>}
      {children(state.data)}
    </>
  ) : (
    <p role="status">계산 정보를 불러오는 중입니다.</p>
  );
}
