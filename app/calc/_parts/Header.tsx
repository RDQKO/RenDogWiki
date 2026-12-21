'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/components/auth/AuthProvider';
import { useImageStyle } from '@/components/image/ImageReplacementProvider';
import { IMAGE_STYLES, IMAGE_STYLE_LABELS, isImageStyle } from '@lib/imageReplacements';
import ThemeToggle from '@/components/common/ThemeToggle';
import { tools } from '../_lib/tools';
export default function Header() {
  const path = usePathname();
  const { isAdmin, loggedIn, loading } = useAuth();
  const { style, setStyle } = useImageStyle();
  return (
    <header className="rc-header">
      <div className="rc-nav">
        <Link className="rc-brand" href="/calc">
          <svg width="27" height="31" viewBox="0 0 24 28" aria-hidden>
            <path fill="#286840" d="M3 0h18v2h2v24h-2v2H3v-2H1V2h2z" />
            <path fill="#5ab36a" d="M3 2h18v22H3z" />
            <path fill="#e9f7c0" d="M5 4h14v6H5z" />
            <path fill="#fff" d="M5 13h3v3H5zm5 0h3v3h-3zm-5 5h3v3H5zm5 0h3v3h-3z" />
            <path fill="#ffe691" d="M15 13h4v8h-4z" />
          </svg>
          RDCalc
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
        </nav>
        <div className="rc-tools">
          <Link href="/">위키</Link>
          {!loading &&
            (isAdmin ? (
              <Link href="/calc/manage">관리</Link>
            ) : !loggedIn ? (
              <Link href={'/login?next=' + encodeURIComponent(path || '/calc')}>로그인</Link>
            ) : null)}
          <select
            aria-label="이미지 표시 모드"
            value={style}
            onChange={(e) => {
              if (isImageStyle(e.target.value)) setStyle(e.target.value);
            }}
          >
            {IMAGE_STYLES.map((k) => (
              <option key={k} value={k}>
                {IMAGE_STYLE_LABELS[k]}
              </option>
            ))}
          </select>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
