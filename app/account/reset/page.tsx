'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import WikiHeader from '@/components/common/Header';
import { useAuth } from '@/components/auth/AuthProvider';
import AccountRecoveryModal from '@/components/auth/AccountRecoveryModal';
import styles from '@/components/auth/accountRecovery.module.css';
export default function ResetPasswordPage() {
  const auth = useAuth(),
    token = useRef(''),
    sending = useRef(false),
    initialized = useRef(false);
  const [ready, setReady] = useState(false),
    [valid, setValid] = useState(false),
    [password, setPassword] = useState(''),
    [confirm, setConfirm] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [done, setDone] = useState(false),
    [recovery, setRecovery] = useState(false);
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    token.current = new URLSearchParams(window.location.hash.slice(1)).get('token') || '';
    setValid(/^[-_A-Za-z0-9]{43}$/.test(token.current));
    setReady(true);
    if (window.location.hash)
      window.history.replaceState(window.history.state, '', window.location.pathname);
  }, []);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (sending.current) return;
    if (password !== confirm) {
      setError('새 비밀번호가 서로 일치하지 않습니다.');
      return;
    }
    if (new TextEncoder().encode(password).length > 72) {
      setError('비밀번호는 UTF-8 기준 72바이트 이내로 입력해주세요.');
      return;
    }
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: token.current, newPassword: password }),
        }),
        data = await r.json().catch(() => null);
      if (!r.ok) throw new Error(data?.error || '비밀번호를 재설정하지 못했습니다.');
      token.current = '';
      setPassword('');
      setConfirm('');
      setDone(true);
      auth.clearAuth();
    } catch (error) {
      setError(error instanceof Error ? error.message : '서버 연결을 확인해주세요.');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  return (
    <div className={styles.accountPage}>
      <WikiHeader user={auth.user} />
      <main className={styles.resetMain}>
        <section className={styles.resetCard}>
          <h1>{done ? '비밀번호 재설정 완료' : '비밀번호 재설정'}</h1>
          {!ready ? (
            <p role="status">재설정 링크를 확인하고 있습니다…</p>
          ) : done ? (
            <>
              <p>
                새 비밀번호로 로그인해주세요.
                <br />
                다른 기기의 기존 로그인도 모두 로그아웃했습니다.
              </p>
              <div className={styles.resetLinks}>
                <Link href="/login" className="rd-btn primary" prefetch={false}>
                  로그인하기
                </Link>
              </div>
            </>
          ) : !valid ? (
            <>
              <p>
                올바른 재설정 링크가 필요합니다. 이메일의 최신 링크를 열거나 비밀번호 찾기를 다시
                요청해주세요.
              </p>
              <div className={styles.resetLinks}>
                <button type="button" className="rd-btn primary" onClick={() => setRecovery(true)}>
                  비밀번호 찾기
                </button>
              </div>
            </>
          ) : (
            <>
              <p>
                새 비밀번호를 입력해주세요.
                <br />
                8자 이상·UTF-8 기준 72바이트 이내로 설정할 수 있습니다.
              </p>
              <form className={styles.form} onSubmit={submit}>
                <label>
                  새 비밀번호
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={busy}
                  />
                </label>
                <label>
                  새 비밀번호 확인
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    disabled={busy}
                  />
                </label>
                {error && (
                  <p role="alert" className={styles.error}>
                    {error}
                  </p>
                )}
                <button className="rd-btn primary" type="submit" disabled={busy}>
                  {busy ? '재설정 중…' : '비밀번호 재설정'}
                </button>
              </form>
              <div className={styles.resetLinks}>
                <button type="button" disabled={busy} onClick={() => setRecovery(true)}>
                  안내 메일 다시 받기
                </button>
              </div>
            </>
          )}
        </section>
      </main>
      {recovery && <AccountRecoveryModal kind="password" onClose={() => setRecovery(false)} />}
    </div>
  );
}
