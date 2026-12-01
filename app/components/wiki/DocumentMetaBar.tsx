'use client';
import { useId, useRef, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth/AuthProvider';
import { ModalCard } from '@/components/common/Modal';
import { REVISION_KINDS, type RevisionKind } from '@/wiki/lib/revisionRequests';
import { formatWikiDate, wikiDate } from '@/wiki/lib/wikiDate';
import styles from './revisionWorkflow.module.css';

export default function DocumentMetaBar({
  documentId,
  title,
  updatedAt,
}: {
  documentId: number;
  title: string;
  updatedAt?: string | null;
}) {
  const auth = useAuth(),
    formId = useId();
  const [open, setOpen] = useState(false),
    [kind, setKind] = useState<RevisionKind>('error');
  const [section, setSection] = useState(''),
    [description, setDescription] = useState(''),
    [suggestion, setSuggestion] = useState('');
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [resultId, setResultId] = useState<number | null>(null),
    [existingId, setExistingId] = useState<number | null>(null);
  const requestId = useRef(''),
    sending = useRef(false);
  const date = wikiDate(updatedAt),
    display = formatWikiDate(updatedAt);
  const changed = () => {
    requestId.current = '';
    setError('');
    setExistingId(null);
  };
  const close = () => {
    if (!sending.current) setOpen(false);
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError('');
    setExistingId(null);
    requestId.current ||= crypto.randomUUID();
    try {
      const response = await fetch('/api/revision-requests', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId,
          kind,
          section,
          description,
          suggestion,
          clientRequestId: requestId.current,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setExistingId(data?.existingId ?? null);
        throw new Error(data?.error || '요청을 접수하지 못했습니다. 다시 시도해주세요.');
      }
      setResultId(Number(data.id));
      setDescription('');
      setSuggestion('');
      setSection('');
      requestId.current = '';
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : '서버에 연결하지 못했습니다. 입력 내용을 유지했습니다.',
      );
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  return (
    <>
      <div className={styles.meta}>
        <span className={styles.updated}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="8.5" />
            <path d="M12 7v5l3 2" />
          </svg>
          <span>
            문서 마지막 수정{' '}
            <time dateTime={date?.toISOString()} title="한국 표준시 (KST)">
              {display || '수정 시간 정보 없음'}
            </time>
          </span>
        </span>
        <button
          type="button"
          className={styles.requestButton}
          onClick={() => {
            setResultId(null);
            setOpen(true);
          }}
        >
          수정 요청
        </button>
      </div>
      <ModalCard
        open={open}
        onClose={close}
        title={resultId ? '수정 요청 접수 완료' : '문서 수정 요청'}
        width={580}
        actions={
          resultId ? (
            <>
              <button type="button" className="rd-btn secondary" onClick={close}>
                닫기
              </button>
              <Link
                className="rd-btn primary"
                href={`/mypage?request=${resultId}`}
                prefetch={false}
              >
                내 요청 확인
              </Link>
            </>
          ) : auth.loggedIn ? (
            <>
              <button type="button" className="rd-btn secondary" onClick={close} disabled={busy}>
                취소
              </button>
              <button
                className="rd-btn primary"
                type="submit"
                form={formId}
                disabled={busy || description.trim().length < 10}
              >
                {busy ? '접수 중…' : '요청 보내기'}
              </button>
            </>
          ) : (
            <button type="button" className="rd-btn secondary" onClick={close}>
              닫기
            </button>
          )
        }
      >
        {resultId ? (
          <p className={styles.help}>
            요청 #{resultId}을 접수했습니다. 작성자가 확인한 처리 상태와 답변은 마이페이지에서 볼 수
            있습니다.
          </p>
        ) : auth.loading ? (
          <p role="status">로그인 상태를 확인하고 있습니다.</p>
        ) : auth.degraded ? (
          <div className={styles.help}>
            계정 정보를 확인하지 못했습니다. 입력 전에 다시 확인해주세요.
            <button
              type="button"
              className="rd-btn secondary"
              onClick={() => void auth.refreshAuth({ force: true })}
            >
              다시 확인
            </button>
          </div>
        ) : !auth.loggedIn ? (
          <div className={styles.help}>
            <p>로그인하면 이 문서의 오류나 보완할 내용을 남기고 처리 결과를 확인할 수 있습니다.</p>
            <Link
              href={`/login?next=${encodeURIComponent(`/wiki?id=${documentId}`)}`}
              className="rd-btn primary"
              prefetch={false}
            >
              로그인하기
            </Link>
          </div>
        ) : (
          <form id={formId} className={styles.form} onSubmit={submit}>
            <p className={styles.documentName}>{title}</p>
            <p className={styles.help}>
              틀린 내용과 위치를 알려주세요. 요청 내용은 본인과 작성자·관리자에게만 표시됩니다.
            </p>
            <label>
              요청 유형
              <select
                value={kind}
                disabled={busy}
                onChange={(e) => {
                  setKind(e.target.value as RevisionKind);
                  changed();
                }}
              >
                {Object.entries(REVISION_KINDS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              문서 내 위치 <small>선택</small>
              <input
                value={section}
                maxLength={200}
                disabled={busy}
                placeholder="예: 입장 조건 → 필요 아이템"
                onChange={(e) => {
                  setSection(e.target.value);
                  changed();
                }}
              />
            </label>
            <label>
              오류·수정 요청 내용 <small>필수 · 10~4,000자</small>
              <textarea
                value={description}
                rows={5}
                minLength={10}
                maxLength={4000}
                required
                disabled={busy}
                placeholder="어떤 내용이 잘못되었거나 부족한지 구체적으로 알려주세요."
                onChange={(e) => {
                  setDescription(e.target.value);
                  changed();
                }}
              />
            </label>
            <label>
              수정 제안·참고 정보 <small>선택 · 최대 4,000자</small>
              <textarea
                value={suggestion}
                rows={3}
                maxLength={4000}
                disabled={busy}
                onChange={(e) => {
                  setSuggestion(e.target.value);
                  changed();
                }}
                placeholder="정확한 정보나 확인할 수 있는 링크가 있다면 남겨주세요."
              />
            </label>
            {error && (
              <p role="alert" className={styles.error}>
                {error}
                {existingId && (
                  <>
                    {' '}
                    <Link href={`/mypage?request=${existingId}`} prefetch={false}>
                      기존 요청 확인
                    </Link>
                  </>
                )}
              </p>
            )}
          </form>
        )}
      </ModalCard>
    </>
  );
}
