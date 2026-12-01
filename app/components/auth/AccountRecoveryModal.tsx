'use client';
import { useId, useRef, useState } from 'react';
import { ModalCard } from '@/components/common/Modal';
import styles from './accountRecovery.module.css';
export type RecoveryKind = 'username' | 'password';
export default function AccountRecoveryModal({
  kind: initialKind,
  onClose,
  email: initialEmail = '',
  username: initialUsername = '',
}: {
  kind: RecoveryKind;
  onClose: () => void;
  email?: string;
  username?: string;
}) {
  const id = useId(),
    sending = useRef(false);
  const [kind, setKind] = useState<RecoveryKind>(initialKind),
    [email, setEmail] = useState(initialEmail),
    [username, setUsername] = useState(initialUsername),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [sent, setSent] = useState(false);
  const close = () => {
    if (!sending.current) onClose();
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/auth/recovery', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind, email, username }),
        }),
        data = await r.json().catch(() => null);
      if (!r.ok) throw new Error(data?.error || '요청하지 못했습니다. 다시 시도해주세요.');
      setSent(true);
    } catch (error) {
      setError(error instanceof Error ? error.message : '서버 연결을 확인해주세요.');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  return (
    <ModalCard
      open
      title={
        sent ? '이메일 안내를 확인해주세요' : kind === 'username' ? '아이디 찾기' : '비밀번호 찾기'
      }
      width={490}
      onClose={close}
      actions={
        sent ? (
          <button type="button" className="rd-btn primary" onClick={close}>
            확인
          </button>
        ) : (
          <>
            <button type="button" className="rd-btn secondary" disabled={busy} onClick={close}>
              취소
            </button>
            <button type="submit" form={id} className="rd-btn primary" disabled={busy}>
              {busy ? '요청 중…' : '안내 메일 받기'}
            </button>
          </>
        )
      }
    >
      {sent ? (
        <div className={styles.sent}>
          <span className={styles.mailIcon} aria-hidden="true">
            ✉
          </span>
          <h3>
            가입 정보가 일치하면
            <br />
            안내 메일을 보내드립니다.
          </h3>
          <p>
            받은편지함과 스팸함을 확인해주세요.
            <br />
            {kind === 'password'
              ? '비밀번호 재설정 링크는 20분 동안 사용할 수 있습니다.'
              : '가입 정보가 조회되지 않으면 메일이 발송되지 않습니다.'}
          </p>
        </div>
      ) : (
        <form id={id} className={styles.form} onSubmit={submit}>
          <div className={styles.tabs} role="group" aria-label="계정 찾기 종류">
            <button
              type="button"
              aria-pressed={kind === 'username'}
              disabled={busy}
              onClick={() => {
                setKind('username');
                setError('');
              }}
            >
              아이디 찾기
            </button>
            <button
              type="button"
              aria-pressed={kind === 'password'}
              disabled={busy}
              onClick={() => {
                setKind('password');
                setError('');
              }}
            >
              비밀번호 찾기
            </button>
          </div>
          <p>
            {kind === 'username'
              ? '가입한 이메일로 아이디를 안내해드립니다.'
              : '가입한 아이디와 이메일로 비밀번호 재설정 링크를 보내드립니다.'}
          </p>
          {kind === 'password' && (
            <label>
              아이디
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                maxLength={64}
                autoComplete="username"
                required
                disabled={busy}
                placeholder="가입한 아이디"
              />
            </label>
          )}
          <label>
            이메일
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              maxLength={254}
              autoComplete="email"
              required
              disabled={busy}
              placeholder="가입한 이메일 주소"
            />
          </label>
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
        </form>
      )}
    </ModalCard>
  );
}
