'use client';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ModalCard } from '@/components/common/Modal';
import WikiSelect from '@/components/common/WikiSelect';
import {
  REVISION_KINDS,
  REVISION_STATUSES,
  canTransitionRevision,
  type RevisionRequest,
  type RevisionStatus,
} from '@/wiki/lib/revisionRequests';
import { formatWikiDate } from '@/wiki/lib/wikiDate';
import styles from './revisionWorkflow.module.css';

export default function RevisionRequestsPanel({
  manage = false,
  icon,
  className,
}: {
  manage?: boolean;
  /** 제목 왼쪽에 놓을 장식 아이콘(마이페이지 등). */
  icon?: ReactNode;
  /** 패널을 감싸는 화면이 모양을 덧입힐 때 쓰는 클래스. */
  className?: string;
}) {
  const formId = useId();
  const [items, setItems] = useState<RevisionRequest[]>([]),
    [counts, setCounts] = useState<Record<string, number>>({}),
    [cursor, setCursor] = useState<number | null>(null);
  const [filter, setFilter] = useState('all'),
    [query, setQuery] = useState(''),
    [search, setSearch] = useState(''),
    [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true),
    [more, setMore] = useState(false),
    [error, setError] = useState('');
  const [selected, setSelected] = useState<number | null>(null),
    [detail, setDetail] = useState<RevisionRequest | null>(null),
    [detailLoading, setDetailLoading] = useState(false),
    [detailError, setDetailError] = useState('');
  const [status, setStatus] = useState<RevisionStatus>('reviewing'),
    [response, setResponse] = useState(''),
    [busy, setBusy] = useState(false);
  const generation = useRef(0),
    saving = useRef(false);
  const url = `/api/revision-requests?scope=${manage ? 'manage' : 'mine'}&status=${filter}&q=${encodeURIComponent(search)}`;
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);
  useEffect(() => {
    const id = Number(new URLSearchParams(window.location.search).get('request'));
    if (Number.isSafeInteger(id) && id > 0) setSelected(id);
  }, []);
  useEffect(() => {
    const controller = new AbortController(),
      current = ++generation.current;
    setLoading(true);
    setError('');
    setItems([]);
    setCursor(null);
    setMore(false);
    void fetch(url, { cache: 'no-store', signal: controller.signal })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || '목록을 불러오지 못했습니다.');
        if (current === generation.current && !controller.signal.aborted) {
          setItems(data.items);
          setCounts(data.counts);
          setCursor(data.nextCursor);
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message || '서버에 연결하지 못했습니다.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [url, reload]);
  useEffect(() => {
    setDetail(null);
    setDetailError('');
    if (selected === null) return;
    const controller = new AbortController();
    setDetailLoading(true);
    void fetch(`/api/revision-requests/${selected}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || '요청을 불러오지 못했습니다.');
        if (controller.signal.aborted) return;
        setDetail(data);
        setStatus(data.status);
        setResponse(data.response || '');
      })
      .catch((e) => {
        if (!controller.signal.aborted) setDetailError(e.message || '서버에 연결하지 못했습니다.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setDetailLoading(false);
      });
    return () => controller.abort();
  }, [selected, reload]);
  const loadMore = async () => {
    if (more || !cursor) return;
    setMore(true);
    setError('');
    const current = generation.current;
    try {
      const r = await fetch(`${url}&cursor=${cursor}`, { cache: 'no-store' }),
        d = await r.json();
      if (!r.ok) throw new Error(d.error);
      if (current === generation.current) {
        setItems((old) => [...old, ...d.items]);
        setCursor(d.nextCursor);
      }
    } catch (e) {
      if (current === generation.current)
        setError(e instanceof Error ? e.message : '더 불러오지 못했습니다.');
    } finally {
      if (current === generation.current) setMore(false);
    }
  };
  const save = async (withdraw = false) => {
    if (!detail || saving.current) return;
    saving.current = true;
    setBusy(true);
    setDetailError('');
    try {
      const r = await fetch(`/api/revision-requests/${detail.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            expectedVersion: detail.version,
            ...(withdraw ? { action: 'withdraw' } : { status, response }),
          }),
        }),
        d = await r.json();
      if (!r.ok) throw new Error(d.error || '저장하지 못했습니다.');
      window.dispatchEvent(new CustomEvent('rdwiki-revision-requests-changed'));
      setReload((v) => v + 1);
    } catch (e) {
      setDetailError(e instanceof Error ? e.message : '서버에 연결하지 못했습니다.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  const close = () => {
    if (!saving.current) setSelected(null);
  };
  return (
    <section
      className={className ? `${styles.panel} ${className}` : styles.panel}
      aria-label={manage ? '수정 요청 관리' : '내 수정 요청'}
    >
      <div className={styles.panelHeading}>
        {icon}
        <div className={styles.panelTitle}>
          <h2>{manage ? '수정 요청 관리' : '내 수정 요청'}</h2>
          {manage && <p>문서별 오류와 보완 요청을 확인하고 처리 결과를 남겨주세요.</p>}
        </div>
        <button className="rd-btn secondary sm" type="button" onClick={() => setReload((v) => v + 1)}>
          새로고침
        </button>
      </div>
      <div className={styles.filters}>
        <div className={styles.statusFilters}>
          {[['all', '전체'], ...Object.entries(REVISION_STATUSES)].map(([value, label]) => (
            <button
              type="button"
              key={value}
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
            >
              {label}{' '}
              <span>
                {value === 'all'
                  ? Object.values(counts).reduce((a, b) => a + b, 0)
                  : counts[value] || 0}
              </span>
            </button>
          ))}
        </div>
        <input
          type="search"
          aria-label="수정 요청 검색"
          placeholder="문서 제목·요청 내용 검색"
          value={query}
          maxLength={100}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {loading ? (
        <p className={styles.empty} role="status">
          요청을 불러오고 있습니다…
        </p>
      ) : !items.length ? (
        <p className={styles.empty}>
          {error
            ? '새로고침으로 다시 확인해주세요.'
            : search || filter !== 'all'
              ? '조건에 맞는 요청이 없습니다.'
              : manage
                ? '접수된 요청이 없습니다.'
                : '아직 보낸 요청이 없습니다. 문서의 ‘수정 요청’ 버튼으로 의견을 남길 수 있습니다.'}
        </p>
      ) : (
        <ul className={styles.list}>
          {items.map((item) => (
            <li key={item.id}>
              <button type="button" onClick={() => setSelected(Number(item.id))}>
                <span className={styles.listTop}>
                  <span className={styles.badge} data-status={item.status}>
                    {REVISION_STATUSES[item.status]}
                  </span>
                  <strong>{item.document_title}</strong>
                  <small>#{item.id}</small>
                </span>
                <span className={styles.excerpt}>{item.description}</span>
                <span className={styles.listMeta}>
                  {REVISION_KINDS[item.kind]} · {formatWikiDate(item.created_at)}
                  {manage && ` · ${item.requester_name || '탈퇴한 회원'}`}
                  {item.response && ' · 답변 있음'}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {cursor && (
        <button
          type="button"
          className={styles.loadMore}
          disabled={more}
          onClick={() => void loadMore()}
        >
          {more ? '불러오는 중…' : '더 보기'}
        </button>
      )}
      <ModalCard
        open={selected !== null}
        title={`수정 요청 #${selected ?? ''}`}
        width={680}
        onClose={close}
        actions={
          <>
            <button type="button" className="rd-btn secondary" onClick={close} disabled={busy}>
              닫기
            </button>
            {detail && !manage && detail.status === 'pending' && (
              <button
                type="button"
                className="rd-btn secondary"
                disabled={busy}
                onClick={() => void save(true)}
              >
                요청 취소
              </button>
            )}
            {detail && manage && detail.status !== 'cancelled' && (
              <button type="submit" form={formId} className="rd-btn primary" disabled={busy}>
                {busy ? '저장 중…' : '처리 결과 저장'}
              </button>
            )}
          </>
        }
      >
        {detailLoading ? (
          <p role="status">요청을 불러오고 있습니다…</p>
        ) : (
          detail && (
            <div className={styles.detail}>
              <div className={styles.listTop}>
                <span className={styles.badge} data-status={detail.status}>
                  {REVISION_STATUSES[detail.status]}
                </span>
                <strong>{detail.document_title}</strong>
              </div>
              {detail.document_id && (
                <Link
                  className={styles.documentLink}
                  prefetch={false}
                  href={`/wiki?id=${detail.document_id}`}
                >
                  문서 열기 ↗
                </Link>
              )}
              <p className={styles.listMeta}>
                {REVISION_KINDS[detail.kind]} · 접수 {formatWikiDate(detail.created_at)}
                <br />
                최근 처리 {formatWikiDate(detail.updated_at)}
                {manage && ` · ${detail.requester_name || '탈퇴한 회원'}`}
              </p>
              {detail.section && (
                <div>
                  <h3>목차</h3>
                  <p>{detail.section}</p>
                </div>
              )}
              <div>
                <h3>요청 내용</h3>
                <p>{detail.description}</p>
              </div>
              {detail.suggestion && (
                <div>
                  <h3>수정 제안·참고 정보</h3>
                  <p>{detail.suggestion}</p>
                </div>
              )}
              {manage && detail.status !== 'cancelled' ? (
                <form
                  id={formId}
                  className={styles.form}
                  onSubmit={(e) => {
                    e.preventDefault();
                    void save();
                  }}
                >
                  <WikiSelect
                    label="처리 상태"
                    value={status}
                    disabled={busy}
                    onChange={(value) => setStatus(value as RevisionStatus)}
                    options={Object.entries(REVISION_STATUSES)
                      .filter(
                        ([s]) =>
                          s !== 'cancelled' &&
                          canTransitionRevision(detail.status, s as RevisionStatus),
                      )
                      .map(([s, label]) => ({ value: s, label }))}
                  />
                  <label>
                    <span className={styles.fieldHead}>
                      처리 답변 <small>완료·종료 시 필수</small>
                    </span>
                    <textarea
                      rows={4}
                      value={response}
                      onChange={(e) => setResponse(e.target.value)}
                      maxLength={3000}
                      required={status === 'resolved' || status === 'closed'}
                      disabled={busy}
                    />
                  </label>
                  <p className={styles.help}>
                    상태 변경은 문서 내용을 자동 수정하지 않습니다. 문서에 반영한 뒤 완료로
                    처리해주세요.
                  </p>
                </form>
              ) : (
                <div className={styles.answer}>
                  <h3>처리 답변</h3>
                  <p>{detail.response || '아직 답변이 등록되지 않았습니다.'}</p>
                  {detail.responder_name && <small>{detail.responder_name}</small>}
                </div>
              )}
            </div>
          )
        )}
        {detailError && (
          <div role="alert" className={styles.error}>
            {detailError}
            <button
              type="button"
              className="rd-btn secondary"
              onClick={() => setReload((v) => v + 1)}
              disabled={busy}
            >
              다시 불러오기
            </button>
          </div>
        )}
      </ModalCard>
    </section>
  );
}
