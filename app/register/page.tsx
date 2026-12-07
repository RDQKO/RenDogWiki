// =============================================
// File: app/register/page.tsx
// =============================================
/**
 * 회원가입
 * - 한글 입력 제거(stripHangul) 유지
 * - 공통 apiFetch/토스트 사용 + 성공 시 지연 리다이렉트
 */
'use client';

import { useEffect, useRef, useState } from 'react';
import WikiHeader from '@/components/common/Header';
import Link from 'next/link';
import '@/wiki/css/login.css';
import { useRouter } from 'next/navigation';
import { apiFetch, toast } from '@/wiki/lib/fetcher';

type FormState = {
  email: string;
  username: string;
  password: string;
  confirmPassword: string;
  minecraftName: string;
};

type FieldErrors = Partial<Record<'email'|'username'|'minecraftName'|'password'|'confirmPassword', string>>;

/* ===== 한글 차단 유틸 ===== */
const HANGUL_GLOBAL = /[\uAC00-\uD7A3\u1100-\u11FF\u3131-\u318E]/g;
const stripHangul = (s: string) => s.replace(HANGUL_GLOBAL, '');
/* ======================== */

export default function RegisterPage() {
  const router = useRouter();
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [form, setForm] = useState<FormState>({
    email: '',
    username: '',
    password: '',
    confirmPassword: '',
    minecraftName: '',
  });

  const [message, setMessage] = useState('');
  const [messageTone, setMessageTone] = useState<'success' | 'error'>('error');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(false);

  // ✅ 한글 입력을 즉시 제거
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    let v = value;

    // 모든 주요 필드에 한글 차단 적용
    if (
      name === 'email' ||
      name === 'username' ||
      name === 'password' ||
      name === 'confirmPassword' ||
      name === 'minecraftName'
    ) {
      v = stripHangul(v);
    }

    setForm(prev => ({ ...prev, [name]: v }));
    setErrors(prev => ({ ...prev, [name]: undefined })); // 입력 시 해당 에러 클리어
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setMessageTone('error');
    setErrors({});

    // 비밀번호 재입력 검증
    if (form.password !== form.confirmPassword) {
      setErrors({ confirmPassword: '비밀번호가 일치하지 않습니다.' });
      return;
    }

    setLoading(true);
    try {
      const data = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: {
          email: form.email.trim(),
          username: form.username.trim(),
          password: form.password,
          minecraftName: form.minecraftName.trim(),
        },
      });

      // 성공
      setMessageTone('success');
      setMessage('회원가입 성공! 이메일을 확인해주세요.\n잠시후 로그인 페이지로 이동합니다.');
      toast.success('회원가입 성공! 이메일을 확인해주세요.');
      redirectTimerRef.current = setTimeout(() => { router.push('/login'); }, 1800);
      setForm({ email: '', username: '', password: '', confirmPassword: '', minecraftName: '' });

    } catch (e: any) {
      // 409 필드 중복 처리
      if (e?.status === 409 && e?.data?.fields) {
        const fe: FieldErrors = {};
        if (e.data.fields.email) fe.email = '이미 사용 중인 이메일입니다.';
        if (e.data.fields.username) fe.username = '이미 사용 중인 아이디입니다.';
        if (e.data.fields.minecraftName) fe.minecraftName = '이미 사용 중인 닉네임입니다.';
        setErrors(fe);
        setMessage('중복된 항목이 있습니다. 빨간 메시지를 확인하세요.');
        return;
      }
      // apiFetch가 에러 토스트 처리하므로 여기서는 보조 메시지만
      setMessage(e?.message || '회원가입 실패');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    };
  }, []);

  return (
    <div className="login-page-root register-page-root">
      <WikiHeader user={null} />
      <main className="login-bg">
        <div className="login-decoration login-decoration-one" aria-hidden="true" />
        <div className="login-decoration login-decoration-two" aria-hidden="true" />
        <section className="login-shell register-shell">
          <aside className="login-guide">
            <span className="login-guide-kicker">RENDOG WIKI</span>
            <h1>렌독위키에<br />오신 것을 환영합니다</h1>
            <p>계정을 만들고 렌독서버의 다양한 정보를 더 편리하게 이용해 보세요.</p>
            <div className="login-guide-points">
              <div><span>01</span> 문서와 가이드 탐색</div>
              <div><span>02</span> 즐겨찾기와 최근 문서</div>
              <div><span>03</span> 문서 수정 요청</div>
            </div>
          </aside>
          <div id="form-ui">
          <form id="form" onSubmit={handleSubmit} autoComplete="on" noValidate>
            <div id="form-body">
              <div id="welcome-lines">
                <span className="login-form-kicker">RENDOG WIKI</span>
                <div id="welcome-line-1">회원가입</div>
                <div id="welcome-line-2">계정 정보를 입력해 위키에 가입하세요.</div>
              </div>

              <div id="input-area">
                {/* 이메일 */}
                <div className="login-input-group">
                  <label htmlFor="email" className="login-field-label">이메일</label>
                  <span className="login-input-box">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <input
                    type="email"
                    name="email"
                    id="email"
                    required
                    className="login-input"
                    value={form.email}
                    onChange={handleChange}
                    autoComplete="email"
                    autoCapitalize="off"
                    autoCorrect="off"
                    placeholder="example@email.com"
                    spellCheck={false}
                    aria-invalid={!!errors.email}
                    aria-describedby={errors.email ? 'email-error' : undefined}
                  />
                  </span>
                  {errors.email && <p id="email-error" className="input-error">{errors.email}</p>}
                </div>

                {/* 아이디 */}
                <div className="login-input-group">
                  <label htmlFor="username" className="login-field-label">아이디</label>
                  <span className="login-input-box">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <circle cx="12" cy="8" r="4" /><path d="M4.5 20a7.5 7.5 0 0 1 15 0" strokeLinecap="round" />
                    </svg>
                    <input
                    type="text"
                    name="username"
                    id="username"
                    required
                    className="login-input"
                    value={form.username}
                    onChange={handleChange}
                    autoComplete="username"
                    autoCapitalize="off"
                    autoCorrect="off"
                    placeholder="아이디 입력"
                    spellCheck={false}
                    aria-invalid={!!errors.username}
                    aria-describedby={errors.username ? 'username-error' : undefined}
                  />
                  </span>
                  {errors.username && <p id="username-error" className="input-error">{errors.username}</p>}
                </div>

                {/* 비밀번호 */}
                <div className="login-input-group">
                  <label htmlFor="password" className="login-field-label">비밀번호</label>
                  <span className="login-input-box">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <rect x="4" y="10" width="16" height="10" rx="3" /><path d="M8 10V7a4 4 0 0 1 8 0v3" strokeLinecap="round" />
                    </svg>
                    <input
                    type="password"
                    name="password"
                    id="password"
                    required
                    className="login-input"
                    value={form.password}
                    onChange={handleChange}
                    autoComplete="new-password"
                    placeholder="비밀번호 입력"
                    spellCheck={false}
                    aria-invalid={!!errors.password}
                    aria-describedby={errors.password ? 'password-error' : undefined}
                  />
                  </span>
                  {errors.password && <p id="password-error" className="input-error">{errors.password}</p>}
                </div>

                {/* 비밀번호 재입력 */}
                <div className="login-input-group">
                  <label htmlFor="confirmPassword" className="login-field-label">비밀번호 확인</label>
                  <span className="login-input-box">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <rect x="4" y="10" width="16" height="10" rx="3" /><path d="M8 10V7a4 4 0 0 1 8 0v3" strokeLinecap="round" />
                    </svg>
                    <input
                    type="password"
                    name="confirmPassword"
                    id="confirmPassword"
                    required
                    className="login-input"
                    value={form.confirmPassword}
                    onChange={handleChange}
                    autoComplete="new-password"
                    placeholder="비밀번호 확인 입력"
                    spellCheck={false}
                    aria-invalid={!!errors.confirmPassword}
                    aria-describedby={errors.confirmPassword ? 'confirmPassword-error' : undefined}
                  />
                  </span>
                  {errors.confirmPassword && <p id="confirmPassword-error" className="input-error">{errors.confirmPassword}</p>}
                </div>

                {/* 마인크래프트 닉네임 */}
                <div className="login-input-group">
                  <label htmlFor="minecraftName" className="login-field-label">마인크래프트 닉네임</label>
                  <span className="login-input-box">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8 9h2m4 0h2m-6 7v-3h4v3" strokeLinecap="round" />
                    </svg>
                    <input
                    type="text"
                    name="minecraftName"
                    id="minecraftName"
                    required
                    className="login-input"
                    value={form.minecraftName}
                    onChange={handleChange}
                    autoComplete="off"
                    autoCapitalize="off"
                    autoCorrect="off"
                    placeholder="마인크래프트 닉네임 입력"
                    spellCheck={false}
                    aria-invalid={!!errors.minecraftName}
                    aria-describedby={errors.minecraftName ? 'minecraftName-error' : undefined}
                  />
                  </span>
                  {errors.minecraftName && <p id="minecraftName-error" className="input-error">{errors.minecraftName}</p>}
                </div>
              </div>

              <div id="submit-button-cvr">
                <button id="submit-button" type="submit" disabled={loading}>
                  {loading && <span className="login-button-spinner" />}
                  {loading ? '처리 중...' : '가입하기'}
                </button>
              </div>

              <div className="login-links">
                <span>이미 계정이 있나요?</span>
                <Link href="/login">로그인</Link>
              </div>
              {message && <p className={`login-message is-${messageTone}`} aria-live="polite">{message}</p>}
              <Link className="login-back-link" href="/">← 홈페이지로 돌아가기</Link>
            </div>
          </form>
          </div>
        </section>
      </main>

      <style jsx global>{`
        .register-page-root .login-bg {
          padding-top: calc(var(--wiki-header-height, 64px) + 24px);
          padding-bottom: 24px;
        }
        .register-page-root #form-ui { padding: 32px 48px; }
        .register-page-root #welcome-lines { margin-bottom: 20px; }
        .register-page-root #input-area { gap: 11px; }
        .register-page-root .login-input-group { gap: 5px; margin: 0; }
        .register-page-root .login-input-box {
          height: 44px;
          color: var(--muted);
          background: var(--input-bg);
          border-color: var(--input-border);
        }
        .register-page-root .login-input-box:focus-within {
          color: var(--accent);
          border-color: var(--rd-brand);
          box-shadow: var(--rd-focus-ring);
        }
        .register-page-root .login-input { color: var(--input-fg); }
        .register-page-root .login-input::placeholder { color: var(--muted-2); }
        .register-page-root #welcome-line-2,
        .register-page-root .login-links,
        .register-page-root .login-back-link { color: var(--muted); }
        .register-page-root .login-links a { color: var(--accent); }
        .register-page-root .login-form-kicker {
          color: var(--rd-brand-strong);
          background: var(--rd-brand-soft);
          border-color: var(--rd-brand-border);
        }
        .register-page-root .login-input-box:has(input[aria-invalid="true"]) {
          border-color: var(--rd-danger);
        }
        .register-page-root .input-error {
          margin: 0;
          font-size: 12px;
          color: var(--rd-danger);
          font-weight: 600;
        }
        .register-page-root .login-message.is-error {
          color: var(--rd-danger);
          background: var(--rd-danger-soft);
          border-color: var(--rd-danger);
        }
        .register-page-root .login-message.is-success {
          color: var(--rd-brand-strong);
          background: var(--rd-brand-soft);
          border-color: var(--rd-brand-border);
        }
        .register-page-root #submit-button-cvr { margin-top: 18px; }
        .register-page-root .login-links { margin-top: 14px; }
        .register-page-root .login-back-link { margin-top: 12px; }
        @media (max-width: 800px) {
          .register-page-root #form-ui { padding: 26px 28px 30px; }
        }
        @media (max-width: 480px) {
          .register-page-root #form-ui { padding: 24px 20px 26px; }
          .register-page-root .login-bg {
            padding-top: calc(var(--wiki-header-height, 64px) + 14px);
          }
        }
      `}</style>
    </div>
  );
}
