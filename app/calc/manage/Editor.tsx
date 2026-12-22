'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {
  type Catalog,
  type Entry,
  type Kind,
  type Row,
  problem,
  newRow,
  newEntry,
  periods,
  chanceTotal,
} from '../_lib/engine';
import { Icon, Panel, Num, Select } from '../_parts/shared';
const Picker = dynamic(() => import('@/components/image/ImageSelectModal'), { ssr: false });
export default function Editor() {
  const [kind, switchKind] = useState<Kind>('package');
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState<Entry>(newEntry('package'));
  const [dirty, mark] = useState(false);
  const [busy, lock] = useState(false);
  const [msg, notify] = useState('');
  const [picker, pick] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [priceMessage, setPriceMessage] = useState('');
  const box = kind === 'box';
  const change = (p: Partial<Entry>) => {
    mark(true);
    notify('');
    setDraft({ ...draft, ...p });
  };
  const row = (i: number, p: Partial<Row>) =>
    change({ rows: draft.rows.map((v, j) => (i === j ? { ...v, ...p } : v)) });
  const allow = () => !dirty || window.confirm('저장하지 않은 변경 사항을 버릴까요?');
  function select(c: Catalog, i: number, k: Kind) {
    setIndex(i);
    setDraft(c.entries[i] ?? newEntry(k));
    mark(false);
    notify('');
  }
  useEffect(() => {
    const c = new AbortController();
    fetch('/calc/manage/catalog?kind=' + kind, { cache: 'no-store', signal: c.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => {
        if (!c.signal.aborted) {
          setCatalog(data);
          select(data, 0, kind);
        }
      })
      .catch(() => {
        if (!c.signal.aborted) notify('목록을 가져오지 못했습니다. 페이지를 새로고침하세요.');
      });
    return () => c.abort();
  }, [kind]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const original = catalog?.entries[index];
  const pending = !box && !!original?.legacyId && !original.rows.length;
  const error = problem(draft, box, pending);
  async function save(del = false) {
    if (!catalog || busy) return;
    if (del && !window.confirm(draft.name + ' 항목을 목록에서 삭제할까요?')) return;
    if (!del && (!draft.name.trim() || draft.rows.some((x) => !x.name.trim()) || error))
      return notify(error || '이름을 모두 입력하세요.');
    lock(true);
    notify('');
    try {
      const r = await fetch('/calc/manage/catalog', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, index, revision: catalog.revision, entry: del ? null : draft }),
      });
      if (!r.ok) {
        notify(
          r.status === 409
            ? '다른 변경이 먼저 저장되었습니다. 새로고침 후 다시 확인하세요.'
            : r.status === 400
              ? '이름 중복, 이미지와 입력값을 확인하세요.'
              : '저장하지 못했습니다. 로그인 상태와 입력값을 확인하세요.',
        );
        return;
      }
      const next: Catalog = await r.json();
      setCatalog(next);
      select(next, del ? 0 : index, kind);
      notify(del ? '삭제했습니다.' : '저장했습니다.');
    } catch {
      notify('저장 결과를 확인하지 못했습니다. 새로고침 후 확인하세요.');
    } finally {
      lock(false);
    }
  }
  async function refreshPrices() {
    if (refreshing) return;
    setRefreshing(true);
    setPriceMessage('');
    try {
      const response = await fetch('/calc/manage/prices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
        cache: 'no-store',
      });
      if (!response.ok) throw Error();
      const { version } = await response.json();
      // The next visit regenerates the invalidated price cache.
      const latest = await fetch('/calc/data/price', { cache: 'no-store' });
      if (!latest.ok) throw Error();
      const snapshot = await latest.json();
      setPriceMessage(!snapshot.fallback && snapshot.version === version
        ? '시세 갱신 완료'
        : '갱신 요청됨 · 잠시 후 다시 확인');
    } catch {
      setPriceMessage('시세 갱신에 실패했습니다.');
    } finally {
      setRefreshing(false);
    }
  }
  function picture(v: Entry | Row, i: number) {
    return (
      <div className="rc-picture">
        <button
          type="button"
          title="위키 이미지 선택"
          aria-label={v.name + ' 이미지 선택'}
          onClick={() => pick(i)}
        >
          <Icon name={v.name} url={v.image} />
          <span>＋</span>
        </button>
        {v.image && (
          <button
            aria-label="지정 이미지 해제"
            onClick={() => (i === -1 ? change({ image: '' }) : row(i, { image: '' }))}
          >
            ×
          </button>
        )}
      </div>
    );
  }
  return (
    <>
      <div className="rc-line rc-title">
        <h1>계산기 관리</h1>
        <div className="rc-actions rc-price-refresh">
          <span role="status" aria-live="polite">{priceMessage}</span>
          <button type="button" className="rc-btn" disabled={refreshing} onClick={refreshPrices}>
            {refreshing ? '갱신 중…' : '시세 갱신'}
          </button>
        </div>
      </div>
      <fieldset disabled={busy} className="rc-editor">
        <Panel title="목록">
          <div className="rc-tabs">
            {(['package', 'box'] as const).map((k) => (
              <button
                key={k}
                aria-pressed={k === kind}
                onClick={() => {
                  if (k !== kind && allow()) {
                    setCatalog(null);
                    switchKind(k);
                    mark(false);
                    notify('');
                  }
                }}
              >
                {k === 'box' ? '상자·주머니' : '패키지'}
              </button>
            ))}
          </div>
          {catalog && (
            <div className="rc-list">
              <button onClick={() => allow() && select(catalog, catalog.entries.length, kind)}>
                ＋ 새로 만들기
              </button>
              {catalog.entries.map((e, i) => (
                <button
                  key={i}
                  aria-current={index === i}
                  onClick={() => allow() && select(catalog, i, kind)}
                >
                  {e.ended && '[판매 종료] '}
                  {e.name}
                </button>
              ))}
            </div>
          )}
        </Panel>
        {!catalog ? (
          <p>{msg || '목록을 불러오는 중입니다.'}</p>
        ) : (
          <Panel
            title={box ? '상자·주머니 편집' : '패키지 편집'}
            action={<Link href={'/calc/' + kind}>계산기 열기 ↗</Link>}
          >
            <div className="rc-editname">
              {picture(draft, -1)}
              <input
                aria-label="이름"
                placeholder={box ? '상자 이름' : '패키지 이름'}
                value={draft.name}
                maxLength={90}
                onChange={(e) => change({ name: e.target.value })}
              />
            </div>
            {box ? (
              <label className="rc-check">
                <input
                  type="checkbox"
                  checked={draft.equal}
                  onChange={(e) => change({ equal: e.target.checked })}
                />
                모든 보상에 동일한 확률 적용
              </label>
            ) : (
              <div className="rc-pair">
                <Select
                  label="구매 구분"
                  value={draft.period ?? periods[0]}
                  options={periods}
                  onChange={(period) => change({ period })}
                />
                <label className="rc-field">
                  판매 가격 (RP)
                  <Num label="판매 가격" n={draft.rp || NaN} max={100000000} set={(rp) => change({ rp })} />
                </label>
              </div>
            )}
            {!box && (
              <label className="rc-check">
                <input
                  type="checkbox"
                  checked={!!draft.ended}
                  onChange={(e) => change({ ended: e.target.checked })}
                />
                판매 종료
              </label>
            )}
            <p className="rc-note">
              {box
                ? '보상마다 최소·최대 수량을 입력하세요. 고정 수량은 두 값을 동일하게 설정하세요.'
                : pending && !draft.rows.length
                  ? '구성품 검수 중입니다. 확인한 뒤 구성품을 추가하세요.'
                  : '구성품 이름과 수량을 입력하세요.'}{' '}
              왼쪽 버튼에서 위키 이미지를 선택할 수 있습니다.
            </p>
            {draft.rows.map((r, i) => (
              <div key={i} className="rc-editrow">
                <div className="rc-editname">
                  {picture(r, i)}
                  <input
                    value={r.name}
                    maxLength={90}
                    aria-label={'구성품 ' + (i + 1)}
                    placeholder="구성품 이름"
                    onChange={(e) => row(i, { name: e.target.value })}
                  />
                </div>
                <div className="rc-edits">
                  <label>
                    {box ? '최소' : '수량'}
                    <Num
                      n={r.min}
                      label={box ? '최소 수량' : '수량'}
                      set={(min) => row(i, box ? { min } : { min, max: min })}
                    />
                  </label>
                  {box && (
                    <>
                      <label>
                        최대
                        <Num label="최대 수량" n={r.max} set={(max) => row(i, { max })} />
                      </label>
                      {!draft.equal && (
                        <label>
                          확률 (%)
                          <Num
                            label="확률"
                            min={0}
                            max={100}
                            step={0.001}
                            n={r.chance}
                            set={(chance) => row(i, { chance })}
                          />
                        </label>
                      )}
                    </>
                  )}
                  <button
                    aria-label="행 삭제"
                    disabled={!pending && draft.rows.length === 1}
                    onClick={() => change({ rows: draft.rows.filter((_, j) => i !== j) })}
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
            <div className="rc-line">
              <button
                className="rc-btn"
                disabled={draft.rows.length >= 100}
                onClick={() => change({ rows: [...draft.rows, newRow()] })}
              >
                ＋ 구성품 추가
              </button>
              {box && <b>합계 {chanceTotal(draft)}%</b>}
            </div>
            {error && <p className="rc-error">{error}</p>}
            <p role="status">{msg}</p>
            <div className="rc-line rc-save">
              {catalog.entries[index] ? (
                <button className="rc-error" onClick={() => save(true)}>
                  항목 삭제
                </button>
              ) : (
                <span />
              )}
              <button className="rc-primary" disabled={!!error || !dirty} onClick={() => save()}>
                {busy ? '저장 중…' : '저장 및 반영'}
              </button>
            </div>
          </Panel>
        )}
      </fieldset>
      {picker !== null && (
        <Picker
          open
          onClose={() => pick(null)}
          onSelectImage={(image, name, file) => {
            if (file?.mime_type?.startsWith('video/')) {
              notify('이미지 파일을 선택하세요.');
              pick(null);
              return;
            }
            if (picker === -1) change({ image });
            else
              row(picker, {
                image,
                name: draft.rows[picker].name || name?.replace(/\.[^.]+$/, '').replaceAll('_', ' ') || '',
              });
            pick(null);
          }}
        />
      )}
    </>
  );
}
