// =============================================
// File: app/login/page.tsx
// 전체 코드
// =============================================

'use client';

import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ModalCard } from '@/components/common/Modal';
import AccountRecoveryModal, { type RecoveryKind } from '@/components/auth/AccountRecoveryModal';
import recoveryStyles from '@/components/auth/accountRecovery.module.css';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { useAuth } from '@/components/auth/AuthProvider';
import WikiHeader from '@/components/common/Header';
import { DEFAULT_WIKI_DOCUMENT_URL } from '@/wiki/lib/defaultWikiDocument';
import '@/wiki/css/login.css';

const HANGUL_GLOBAL = /[\uAC00-\uD7A3\u1100-\u11FF\u3131-\u318E]/g;

const stripHangul = (value: string) => value.replace(HANGUL_GLOBAL, '');

type MessageTone = 'success' | 'error' | '';

export default function LoginPage() {
  const [recovery, setRecovery] = useState<RecoveryKind | null>(null);
  const { setAuthFromPayload, refreshAuth } = useAuth();
  const [form, setForm] = useState({
    username: '',
    password: '',
  });

  const [message, setMessage] = useState('');

  const [messageTone, setMessageTone] = useState<MessageTone>('');

  const [loading, setLoading] = useState(false);

  const [verificationOpen, setVerificationOpen] = useState(false);
  const [verificationResult, setVerificationResult] = useState<'prompt' | 'sent' | 'verified'>('prompt');
  const [verificationError, setVerificationError] = useState('');
  const [resending, setResending] = useState(false);
  const resendInFlight = useRef(false);

  const router = useRouter();

  const openVerification = () => {
    setVerificationError('');
    setVerificationResult('prompt');
    setVerificationOpen(true);
  };

  const closeVerification = () => {
    if (!resendInFlight.current) setVerificationOpen(false);
  };

  const resendVerification = async () => {
    if (resendInFlight.current) return;
    resendInFlight.current = true;
    setResending(true);
    setVerificationError('');
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ ...form, action: 'resend-verification' }),
      });
      const data = await response.json().catch(() => null);
      if (response.status === 409 && data?.code === 'EMAIL_ALREADY_VERIFIED') {
        setVerificationResult('verified');
        setMessage('이메일 인증이 완료되었습니다. 다시 로그인해주세요.');
        setMessageTone('success');
        return;
      }
      if (!response.ok) {
        const seconds = Number(response.headers.get('Retry-After'));
        if (response.status === 429 && Number.isFinite(seconds) && seconds > 0) {
          setVerificationError(`잠시 후 다시 요청해주세요. (약 ${Math.ceil(seconds / 60)}분 후)`);
        } else {
          setVerificationError(data?.error || '이메일을 보내지 못했습니다. 다시 시도해주세요.');
        }
        return;
      }
      setVerificationResult('sent');
    } catch {
      setVerificationError('서버에 연결하지 못했습니다. 잠시 후 다시 시도해주세요.');
    } finally {
      resendInFlight.current = false;
      setResending(false);
    }
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = event.target;

    const nextValue = name === 'username' || name === 'password' ? stripHangul(value) : value;

    setForm((current) => ({
      ...current,
      [name]: nextValue,
    }));

    if (message) {
      setMessage('');
      setMessageTone('');
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading || resendInFlight.current) return;

    setLoading(true);
    setMessage('');
    setMessageTone('');

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(form),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        if (response.status === 403 && data?.code === 'EMAIL_VERIFICATION_REQUIRED') {
          setMessage('가입한 이메일에서 인증을 완료한 뒤 로그인해주세요.');
          setMessageTone('error');
          openVerification();
          return;
        }
        setMessage(data?.error ?? '아이디 또는 비밀번호를 확인해주세요.');
        setMessageTone('error');
        return;
      }

      setMessage('로그인되었습니다. 위키로 이동합니다.');
      setMessageTone('success');

      if (data?.loggedIn && data?.user) setAuthFromPayload(data);
      else await refreshAuth({ force: true });
      const next = new URLSearchParams(window.location.search).get('next');
      const safeNext =
        next && /^\/(?:wiki|mypage|calc)(?:[/?]|$)/.test(next) && !/[\\\u0000-\u001f]/.test(next);
      router.replace(safeNext ? next : DEFAULT_WIKI_DOCUMENT_URL);
      router.refresh();
    } catch {
      setMessage('서버에 연결하지 못했습니다. 잠시 후 다시 시도해주세요.');
      setMessageTone('error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page-root">
      <WikiHeader user={null} />

      <main className="login-bg">
        <div className="login-decoration login-decoration-one" aria-hidden="true" />
        <div className="login-decoration login-decoration-two" aria-hidden="true" />

        <section className="login-shell">
          <aside className="login-guide">
            <span className="login-guide-kicker">RENDOG WIKI</span>

            <h1>
              렌독서버의 정보를
              <br />
              한곳에서 확인하세요
            </h1>

            <p>
              필요한 문서와 가이드를 빠르게 찾고, 작성 권한이 있다면 위키 관리 기능도 이용할 수
              있습니다.
            </p>

            <div className="login-guide-points">
              <div>
                <span>01</span>
                문서와 가이드 탐색
              </div>
              <div>
                <span>02</span>
                즐겨찾기와 최근 문서
              </div>
              <div>
                <span>03</span>
                권한별 관리 기능
              </div>
            </div>
          </aside>

          <div id="form-ui">
            <form id="form" onSubmit={handleSubmit} autoComplete="on">
              <div id="form-body">
                <div id="welcome-lines">
                  <span className="login-form-kicker">다시 만나서 반가워요</span>
                  <div id="welcome-line-1">로그인</div>
                  <div id="welcome-line-2">계정 정보를 입력해 위키를 이용하세요.</div>
                </div>

                <div id="input-area">
                  <label className="login-input-group">
                    <span className="login-field-label">아이디</span>

                    <span className="login-input-box">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                      >
                        <circle cx="12" cy="8" r="4" />
                        <path d="M4.5 20a7.5 7.5 0 0 1 15 0" strokeLinecap="round" />
                      </svg>

                      <input
                        type="text"
                        name="username"
                        id="username"
                        required
                        disabled={loading || verificationOpen}
                        className="login-input"
                        value={form.username}
                        onChange={handleChange}
                        autoComplete="username"
                        autoCapitalize="off"
                        autoCorrect="off"
                        placeholder="아이디 입력"
                        spellCheck={false}
                      />
                    </span>
                  </label>

                  <label className="login-input-group">
                    <span className="login-field-label">비밀번호</span>

                    <span className="login-input-box">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                      >
                        <rect x="4" y="10" width="16" height="10" rx="3" />
                        <path d="M8 10V7a4 4 0 0 1 8 0v3" strokeLinecap="round" />
                      </svg>

                      <input
                        type="password"
                        name="password"
                        id="password"
                        required
                        disabled={loading || verificationOpen}
                        className="login-input"
                        value={form.password}
                        onChange={handleChange}
                        autoComplete="current-password"
                        placeholder="비밀번호 입력"
                        spellCheck={false}
                      />
                    </span>
                  </label>
                </div>

                <div id="submit-button-cvr">
                  <button id="submit-button" type="submit" disabled={loading}>
                    {loading && <span className="login-button-spinner" />}
                    {loading ? '로그인 중' : '로그인'}
                  </button>
                </div>

                <div className={recoveryStyles.resetLinks}>
                  <button type="button" onClick={() => setRecovery('username')}>
                    아이디 찾기
                  </button>
                  <span aria-hidden="true">·</span>
                  <button type="button" onClick={() => setRecovery('password')}>
                    비밀번호 찾기
                  </button>
                </div>
                <div className="login-links">
                  <span>아직 계정이 없나요?</span>
                  <Link href="/register">회원가입</Link>
                </div>

                {message && (
                  <p className={`login-message is-${messageTone}`} aria-live="polite">
                    {message}
                  </p>
                )}

                <Link className="login-back-link" href="/">
                  ← 홈페이지로 돌아가기
                </Link>
              </div>
            </form>
          </div>
        </section>
      </main>
      {verificationOpen && (
        <ModalCard
          open
          width={490}
          title={verificationResult === 'sent' ? '인증 이메일을 보냈습니다' : verificationResult === 'verified' ? '이메일 인증 완료' : '이메일 인증이 필요합니다'}
          onClose={closeVerification}
          actions={
            verificationResult === 'prompt' ? (
              <>
                <button type="button" className="rd-btn secondary" disabled={resending} onClick={closeVerification}>닫기</button>
                <button type="button" className="rd-btn primary" disabled={resending} onClick={resendVerification}>
                  {resending ? '전송 중…' : '인증 이메일 다시 보내기'}
                </button>
              </>
            ) : (
              <button type="button" className="rd-btn primary" onClick={closeVerification}>확인</button>
            )
          }
        >
          <div className={recoveryStyles.sent}>
            <span className={recoveryStyles.mailIcon} aria-hidden="true">✉</span>
            {verificationResult === 'verified' ? (
              <p>이미 인증이 완료된 계정입니다. 이 창을 닫고 다시 로그인해주세요.</p>
            ) : (
              <>
                <h3>{verificationResult === 'sent' ? '가입한 이메일을 확인해주세요' : '아직 이메일 인증이 완료되지 않았어요'}</h3>
                <p>
                  회원가입할 때 입력한 이메일의 받은편지함에서 렌독위키 인증 메일을 열고
                  &apos;이메일 인증하기&apos; 버튼을 눌러주세요. 인증을 완료한 후 다시 로그인하면 됩니다.
                </p>
                <p style={{ marginTop: 12 }}>
                  메일이 보이지 않는다면 스팸함을 확인해주세요.
                  {verificationResult === 'prompt' && ' 그래도 찾을 수 없다면 아래 버튼으로 인증 메일을 다시 받을 수 있습니다.'}
                </p>
              </>
            )}
          </div>
          {verificationError && <p className={recoveryStyles.error} role="alert">{verificationError}</p>}
        </ModalCard>
      )}
      {recovery && <AccountRecoveryModal kind={recovery} onClose={() => setRecovery(null)} />}
    </div>
  );
}
