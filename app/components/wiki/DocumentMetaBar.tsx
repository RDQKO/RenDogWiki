'use client';
import { useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth/AuthProvider';
import { ModalCard } from '@/components/common/Modal';
import WikiSelect from '@/components/common/WikiSelect';
import { REVISION_KINDS, type RevisionKind } from '@/wiki/lib/revisionRequests';
import { formatWikiDate, wikiDate } from '@/wiki/lib/wikiDate';
import styles from './revisionWorkflow.module.css';

import type { Heading } from '@/wiki/lib/extractHeadings';
import { GuideIcon } from '@/components/wiki-render/GuideReader';
import { revisionSections } from './revisionSections';

export default function DocumentMetaBar({
  documentId,
  title,
  icon,
  headings = [],
  currentHeading,
  updatedAt,
}: {
  documentId: number;
  title: string;
  icon?: string | null;
  headings?: Heading[];
  currentHeading?: React.RefObject<string>;
  updatedAt?: string | null;
}) {
  const auth = useAuth(),
    formId = useId();
  const [open, setOpen] = useState(false),
    [kind, setKind] = useState<RevisionKind>('error');
  const sections = useMemo(() => revisionSections(headings), [headings]);
  const [sectionId, setSectionId] = useState(''),
    [description, setDescription] = useState('');
  const selected = sections.find((item) => item.value === sectionId);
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
          section: selected?.section ?? '',
          description,
          clientRequestId: requestId.current,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setExistingId(data?.existingId ?? null);
        throw new Error(data?.error || '요청을 접수하지 못했습니다. 다시 시도해주세요.');
      }
      setResultId(Number(data.id));
      window.dispatchEvent(new CustomEvent('rdwiki-revision-requests-changed'));
      setDescription('');
      setSectionId('');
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
      <div className={styles.requestAction}>
        <button
          type="button"
          className={styles.requestButton}
          aria-describedby={`${formId}-updated`}
          onClick={() => {
            if (!description.trim() && !requestId.current) {
              setSectionId(currentHeading?.current || '');
            }
            setResultId(null);
            setOpen(true);
          }}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true" className={styles.requestIcon}>
            <path d="M3.5 16.5h3l8.6-8.6a1.6 1.6 0 0 0 0-2.3l-.7-.7a1.6 1.6 0 0 0-2.3 0L3.5 13.5v3Z" />
            <path d="m10.8 6.2 3 3" />
          </svg>
          수정 요청
        </button>
        <span id={`${formId}-updated`} role="tooltip" className={styles.updatedTooltip}>
          <span>마지막 수정</span>
          <time dateTime={date?.toISOString()}>{display || '수정 시간 정보 없음'}</time>
        </span>
      </div>
      <ModalCard
        open={open}
        onClose={close}
        title={resultId ? '수정 요청 접수 완료' : '문서 수정 요청'}
        width={550}
        headerClassName={styles.requestHeading}
        subtitle={<p className={styles.documentName}>
          <GuideIcon icon={icon || undefined} />{title}
        </p>}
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
          ) : auth.loading ? (
            <button type="button" className="rd-btn secondary" onClick={close}>
              닫기
            </button>
          ) : auth.degraded ? (
            <>
              <button type="button" className="rd-btn secondary" onClick={close}>
                닫기
              </button>
              <button
                type="button"
                className="rd-btn primary"
                onClick={() => void auth.refreshAuth({ force: true })}
              >
                다시 확인
              </button>
            </>
          ) : !auth.loggedIn ? (
            <>
              <button type="button" className="rd-btn secondary" onClick={close}>
                닫기
              </button>
              <Link
                href={`/login?next=${encodeURIComponent(`/wiki?id=${documentId}`)}`}
                className="rd-btn primary"
                prefetch={false}
              >
                로그인하기
              </Link>
            </>
          ) : (
            <>
              <button type="button" className="rd-btn secondary" disabled={busy} onClick={close}>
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
          <p className={styles.help}>계정 정보를 확인하지 못했습니다. 다시 확인해주세요.</p>
        ) : !auth.loggedIn ? (
          <div className={styles.guestPrompt}>
            <span className={styles.guestIcon} aria-hidden="true">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M10 4H5v16h5M11 12h10m-4-4 4 4-4 4" />
              </svg>
            </span>
            <p>
              로그인하면 문서 수정 요청을 보낼 수 있습니다
            </p>
          </div>
        ) : (
          <form id={formId} className={styles.form} onSubmit={submit}>
            <div className={styles.kinds} role="group" aria-label="요청 유형">
              <span>요청 유형</span>
              {Object.entries(REVISION_KINDS).map(([value, label]) => (
                <button type="button" key={value} disabled={busy} aria-pressed={kind === value}
                  onClick={() => {
                    if (kind === value) return;
                    setKind(value as RevisionKind);
                    changed();
                  }}>
                  {label}
                </button>
              ))}
            </div>
            <WikiSelect
              label="목차"
              value={selected?.value ?? ''}
              disabled={busy || !sections.length}
              options={[
                { value: '', label: '문서 전체' },
                ...sections.map(({ value, label, level, icon }) => ({
                  value,
                  label: <span className={styles.sectionEntry} data-level={level}>
                    <GuideIcon icon={icon} />{label}
                  </span>,
                })),
              ]}
              onChange={(value) => {
                if (value === sectionId) return;
                setSectionId(value);
                changed();
              }}
            />
            <label>
              <span className={styles.fieldHead}>
                수정할 내용 <small>필수 · 10자 이상　{description.length.toLocaleString()} / 4,000</small>
              </span>
              <textarea
                value={description}
                rows={5}
                minLength={10}
                maxLength={4000}
                required
                disabled={busy}
                placeholder="어느 부분이 어떻게 바뀌면 좋을지 알려주세요."
                onChange={(e) => {
                  setDescription(e.target.value);
                  changed();
                }}
              />
            </label>
            <p className={styles.help}>
              요청은 본인과 작성자, 관리자만 볼 수 있어요.
            </p>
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
