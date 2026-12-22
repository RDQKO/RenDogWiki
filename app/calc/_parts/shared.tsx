'use client';
import { useEffect, useState, useRef, useId, type ReactNode, type KeyboardEvent } from 'react';
import ManagedImage from '@/components/common/ManagedImage';
import { cdn } from '@lib/cdn';
import assets from '../_lib/images.json';
import { compact, price, split, levels, palette, segments, unit } from '../_lib/engine';
const icons: Record<string, string> = assets;
export function Icon({ name, url }: { name: string; url?: string }) {
  const key =
    icons[
      name
        .replace(/ \(거래 (가능|불가)\)$/, '')
        .replace(/^\[봉인\][ _]*/, '')
        .replace(/[ _\[\]]/g, '')
    ];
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
export function Slot({ name, count, url }: { name: string; count?: number | string; url?: string }) {
  return (
    <span className="rc-slot" title={name}>
      <Icon name={name} url={url} />
      <span aria-hidden="true" className="rc-missing">
        {name.trim().slice(0, 1)}
      </span>
      {count !== undefined && (
        <b className="rc-count" data-long={String(count).length >= 4} aria-label={count + '개'}>
          {count}
        </b>
      )}
    </span>
  );
}
export function Amount({ total }: { total: number | null }) {
  if (total === null || !Number.isSafeInteger(total) || total < 0) return <>—</>;
  return (
    <>
      {segments(total).map(({ level, text }) => (
        <span key={level} className="rc-token" data-level={level} style={{ color: palette[10 - level] }}>
          {text}
        </span>
      ))}
    </>
  );
}
function useCopy(total: number | null) {
  const value = total === null ? '' : compact(total);
  const [status, set] = useState('');
  useEffect(() => {
    if (!status) return;
    const t = setTimeout(() => set(''), 1500);
    return () => clearTimeout(t);
  }, [status]);
  async function copy() {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      set('복사됨');
    } catch {
      set('직접 복사');
    }
  }
  return { copy, status, value };
}
export function Extra({ name, total }: { name: string; total: number | null }) {
  const { copy, status, value } = useCopy(total);
  return (
    <div className="rc-line rc-stat rc-extra">
      <span>{name}</span>
      <button
        type="button"
        disabled={!value}
        onClick={copy}
        title={name + ' 복사'}
        aria-label={name + ' ' + value + ' 복사'}
      >
        <Amount total={total} />
        <small className="rc-copy" aria-live="polite">
          {status || '복사'}
        </small>
      </button>
    </div>
  );
}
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
  const { copy, status, value } = useCopy(total);
  const counts = split(value ? total! : 0);
  const dialog = useRef<HTMLDialogElement>(null);
  const resultId = useId();
  const [mobile, setMobile] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 760px)');
    const sync = () => {
      if (!query.matches) {
        dialog.current?.close();
        setOpen(false);
      }
      setMobile(query.matches);
    };
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);
  const closeResult = () => dialog.current?.close();
  const copyButton = (
    <button type="button" className="rc-btn rc-copy" disabled={!value} onClick={copy} aria-live="polite">
      {status || '복사'}
    </button>
  );
  const content = (
    <aside className={'rc-result' + (detail ? ' rc-detail' : '')}>
      <Panel title={label} action={detail && !mobile ? undefined : copyButton}>
        {detail && (
          <>
            <div className="rc-breakdown rc-columns">
              <span>강화석</span>
              <span>개수</span>
              <span title="전체를 해당 단계로 환산한 수량">환산</span>
            </div>
            {levels.map((level, i) => (
              <div key={level} className="rc-breakdown" data-empty={!counts[i]}>
                <span>
                  <Slot name={level + '강 강화석'} />
                  {level}강
                </span>
                <b>{value ? fmt(counts[i]) : '—'}</b>
                <span>{value ? fmt(total! / unit(level)) : '—'}</span>
              </div>
            ))}
          </>
        )}
        <div className="rc-number" aria-live="polite">
          <div>
            <button
              type="button"
              className="rc-result-value"
              aria-label={value ? value + ' 복사' : '결과 없음'}
              onClick={copy}
              disabled={!value}
            >
              {detail && value && (
                <span className="rc-copy-hint" role="status" data-active={!!status}>
                  {status || '복사'}
                </span>
              )}
              <strong data-long={value.length >= 12} data-very-long={value.length >= 20}>
                <Amount total={total} />
              </strong>
            </button>
            <p>
              {value
                ? '1강 강화석 ' + fmt(total!) + '개'
                : why || (total === null ? '입력 대기 중' : '계산 범위를 확인하세요.')}
            </p>
          </div>
        </div>
        {children}
      </Panel>
    </aside>
  );
  if (!mobile) return content;
  return (
    <>
      <div className="rc-result-bar">
        <button
          type="button"
          className="rc-btn"
          aria-haspopup="dialog"
          aria-controls={resultId}
          aria-expanded={open}
          onClick={() => {
            dialog.current?.showModal();
            setOpen(true);
          }}
        >
          결과 보기
        </button>
      </div>
      <dialog
        ref={dialog}
        id={resultId}
        className="rc-result-modal"
        aria-label={label}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) closeResult();
        }}
      >
        <div className="rc-result-modal-body">
          <div className="rc-result-modal-head">
            <span>계산 결과</span>
            <button type="button" className="rc-menu-trigger" aria-label="결과 닫기" onClick={closeResult}>
              닫기 ×
            </button>
          </div>
          {content}
        </div>
      </dialog>
    </>
  );
}
export function Stepper({
  label,
  n,
  set,
  min = 1,
  max = 1000000,
  jump = 10,
}: {
  label: string;
  n: number;
  set: (value: number) => void;
  min?: number;
  max?: number;
  jump?: number;
}) {
  const change = (delta: number) => set(Math.max(min, Math.min(max, (n || 0) + delta)));
  const button = (dir: number) => (
    <button
      type="button"
      aria-label={label + (dir > 0 ? ' 증가' : ' 감소')}
      title={'클릭 1개 · 우클릭 ' + jump + '개'}
      onClick={() => change(dir)}
      onContextMenu={(e) => {
        e.preventDefault();
        change(dir * jump);
      }}
    >
      {dir > 0 ? '+' : '−'}
    </button>
  );
  return (
    <span className="rc-step">
      {button(-1)}
      <Num label={label} n={n} set={set} min={min} max={max} />
      {button(1)}
    </span>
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
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [above, setAbove] = useState(false);
  const [active, setActive] = useState(0);
  const selected = Math.max(0, options.indexOf(value));
  function show(index = selected) {
    const rect = trigger.current?.getBoundingClientRect();
    setAbove(!!rect && window.innerHeight - rect.bottom < Math.min(300, options.length * 39 + 12) &&
      rect.top > window.innerHeight - rect.bottom);
    setActive(index);
    setOpen(true);
  }
  function choose(index: number) {
    if (options[index] !== undefined) onChange(options[index]);
    setOpen(false);
    trigger.current?.focus();
  }
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  useEffect(() => {
    const menu = list.current;
    const option = menu?.children[active] as HTMLElement | undefined;
    if (!open || !menu || !option) return;
    if (option.offsetTop < menu.scrollTop) menu.scrollTop = option.offsetTop;
    else if (option.offsetTop + option.offsetHeight > menu.scrollTop + menu.clientHeight)
      menu.scrollTop = option.offsetTop + option.offsetHeight - menu.clientHeight;
  }, [open, active]);
  function keys(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === 'Tab') { setOpen(false); return; }
    if (e.key === 'Escape') { if (open) { e.preventDefault(); e.stopPropagation(); setOpen(false); } return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      const n = e.key === 'Home' ? 0 : e.key === 'End' ? options.length - 1 :
        Math.max(0, Math.min(options.length - 1, (open ? active : selected) + (e.key === 'ArrowDown' ? 1 : -1)));
      if (open) setActive(n); else show(n);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (open) choose(active); else show();
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const n = options.findIndex((s) => s.toLowerCase().startsWith(e.key.toLowerCase()));
      if (n >= 0) { e.preventDefault(); if (open) setActive(n); else show(n); }
    }
  }
  return (
    <div className="rc-field rc-select" ref={root} onBlur={(e) => {
      if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
    }}>
      <span id={id + '-label'}>{label}</span>
      <button
        ref={trigger} type="button" role="combobox" className="rc-select-trigger"
        aria-labelledby={id + '-label'} aria-expanded={open} aria-haspopup="listbox"
        aria-controls={open ? id + '-list' : undefined}
        aria-activedescendant={open ? id + '-option-' + active : undefined}
        disabled={!options.length}
        onClick={() => open ? setOpen(false) : show()} onKeyDown={keys}
      >
        <span>{value || '선택'}</span><span className="rc-select-arrow" aria-hidden="true" />
      </button>
      {open && (
        <div ref={list} id={id + '-list'} role="listbox" aria-labelledby={id + '-label'}
          className="rc-select-list" data-above={above}>
          {options.map((s, i) => (
            <div role="option" key={i} id={id + '-option-' + i} aria-selected={s === value}
              data-active={active === i} onPointerMove={() => setActive(i)}
              onMouseDown={(e) => e.preventDefault()} onClick={() => choose(i)}>
              <span>{s}</span>{s === value && <span aria-hidden="true">✓</span>}
            </div>
          ))}
        </div>
      )}
    </div>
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
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => set(e.target.valueAsNumber)}
    />
  );
}
export function StoneInput({
  label,
  value,
  set,
  signed = false,
  readOnly = false,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  signed?: boolean;
  readOnly?: boolean;
}) {
  const negative = signed && value.startsWith('-');
  const raw = negative ? value.slice(1) : value;
  const parsed = price(raw);
  const display = parsed !== null && raw === compact(parsed) && value.length <= 10;
  return (
    <span className="rc-price">
      <input
        aria-label={label}
        autoComplete="off"
        inputMode="text"
        maxLength={36}
        value={value}
        readOnly={readOnly}
        aria-invalid={!!value && parsed === null}
        onChange={(e) => set(e.target.value)}
      />
      {display && (
        <span aria-hidden="true">
          {negative ? '−' : ''}
          <Amount total={parsed} />
        </span>
      )}
    </span>
  );
}
export function Note() {
  return (
    <div className="rc-line rc-columns">
      <span>아이템</span>
      <details>
        <summary>개당 가격</summary>
        <p>
          7강 1개와 6강 2개는 <Amount total={6144} />
          로, 무료는 0으로 입력하세요.
        </p>
      </details>
    </div>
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
