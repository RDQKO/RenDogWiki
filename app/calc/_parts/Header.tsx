'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/components/auth/AuthProvider';
import { useEffect, useRef, useState } from 'react';
import ImageStyleSelector from '@/components/common/ImageStyleSelector';
import ThemeToggle from '@/components/common/ThemeToggle';
import { tools } from '../_lib/tools';
function Brand() {
  return (
    <span className="rc-brand">
      {' '}
      <svg width="27" height="31" viewBox="0 0 24 28" aria-hidden>
        <path fill="#286840" d="M3 0h18v2h2v24h-2v2H3v-2H1V2h2z" />
        <path fill="#5ab36a" d="M3 2h18v22H3z" />
        <path fill="#e9f7c0" d="M5 4h14v6H5z" />
        <path fill="#fff" d="M5 13h3v3H5zm5 0h3v3h-3zm-5 5h3v3H5zm5 0h3v3h-3z" />
        <path fill="#ffe691" d="M15 13h4v8h-4z" />
      </svg>
      RDCalc
    </span>
  );
}

function NewTabIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      aria-hidden="true"
    >
      <path d="M9 2h5v5M14 2 7 9M7 3H2v11h11V9" />
    </svg>
  );
}

function AccountMenu() {
  const path = usePathname();
  const menu = useRef<HTMLDialogElement>(null);
  const { user, isAdmin, loggedIn, loading, hydrated, refreshAuth } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(false);

  const close = () => menu.current?.close();
  useEffect(() => {
    close();
  }, [path]);

  async function logout() {
    setBusy(true);
    setError(false);
    try {
      const r = await fetch('/api/auth/logout', { method: 'POST' });
      if (!r.ok) throw Error();
      window.location.assign('/calc');
    } catch {
      setBusy(false);
      setError(true);
    }
  }

  return (
    <>
      <button
        className="rc-menu-trigger"
        type="button"
        aria-label="메뉴 열기"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="rc-account"
        onClick={() => {
          menu.current?.showModal();
          setOpen(true);
          void refreshAuth();
        }}
      >
        <svg
          viewBox="0 0 24 24"
          width="22"
          height="22"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M3 5h18M3 12h18M3 19h18" />
        </svg>
      </button>
      <dialog
        ref={menu}
        id="rc-account"
        className="rc-drawer"
        aria-label="계산기 메뉴"
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
      >
        <div className="rc-drawer-body">
          <div className="rc-line rc-drawer-head">
            <Link href="/calc" onClick={close} aria-label="계산기 홈">
              <Brand />
            </Link>
            <button type="button" className="rc-menu-trigger" onClick={close} aria-label="메뉴 닫기">
              <svg
                viewBox="0 0 24 24"
                width="22"
                height="22"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M5 5l14 14M19 5 5 19" />
              </svg>
            </button>
          </div>
          <section className="rc-account" aria-label="계정">
            {!hydrated || loading ? (
              <p role="status">계정 확인 중</p>
            ) : loggedIn ? (
              <>
                <strong>{user?.minecraft_name || user?.username}님</strong>
                <div className="rc-line">
                  <Link prefetch={false} href="/mypage" onClick={close}>
                    마이페이지
                  </Link>
                  <button type="button" onClick={logout} disabled={busy}>
                    {busy ? '로그아웃 중' : '로그아웃'}
                  </button>
                </div>
                {error && <p role="alert">로그아웃에 실패했습니다. 다시 시도해 주세요.</p>}
              </>
            ) : (
              <div className="rc-line">
                <Link
                  className="rc-btn"
                  href={'/login?next=' + encodeURIComponent(path || '/calc')}
                  prefetch={false}
                  onClick={close}
                >
                  로그인
                </Link>
                <Link href="/register" prefetch={false} onClick={close}>
                  회원가입
                </Link>
              </div>
            )}
          </section>
          {isAdmin && loggedIn && !loading && (
            <section>
              <h2>관리 메뉴</h2>
              <Link prefetch={false} href="/calc/manage" onClick={close} className="rc-drawer-link">
                <span>
                  계산기 관리 <small>패키지 · 상자 · 주머니</small>
                </span>
                <span aria-hidden="true">→</span>
              </Link>
            </section>
          )}
          <section className="rc-mobile-nav" aria-label="계산기 이동">
            <h2>계산기</h2>
            {tools.map((t) => (
              <Link
                key={t.id}
                href={'/calc/' + t.id}
                aria-current={path === '/calc/' + t.id ? 'page' : undefined}
                prefetch={false}
                onClick={close}
                className="rc-drawer-link"
              >
                {t.name}<span aria-hidden="true">→</span>
              </Link>
            ))}
            <a href="/" target="_blank" rel="noopener noreferrer" className="rc-drawer-link">
              렌독위키 <NewTabIcon />
            </a>
          </section>
          <section>
            <h2>바로가기</h2>
            <Link prefetch={false} href="/calc" onClick={close} className="rc-drawer-link">
              계산기 모음<span aria-hidden="true">→</span>
            </Link>
            <a
              href="/wiki?id=274"
              className="rc-drawer-link"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="위키 시세표 (새 탭)"
            >
              위키 시세표
              <NewTabIcon />
            </a>
          </section>
        </div>
      </dialog>
    </>
  );
}

export default function Header() {
  const path = usePathname();
  return (
    <header className="rc-header">
      <div className="rc-nav">
        <Link href="/calc" aria-label="RDCalc 홈">
          <Brand />
        </Link>
        <nav aria-label="계산기">
          {tools.map((t) => (
            <Link
              key={t.id}
              aria-current={path === '/calc/' + t.id ? 'page' : undefined}
              href={'/calc/' + t.id}
              prefetch={false}
            >
              {t.name}
            </Link>
          ))}
          <a
            className="rc-wiki"
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="렌독위키 (새 탭)"
            title="렌독위키 새 탭에서 열기"
          >
            위키
            <NewTabIcon />
          </a>
        </nav>
        <div className="rc-tools">
          <ImageStyleSelector />
          <ThemeToggle />
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}
