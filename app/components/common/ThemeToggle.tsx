'use client';

import { useEffect, useState } from 'react';
import { readLocalStorage, writeLocalStorage } from '@lib/browserStorage';

type Theme = 'light' | 'dark';

const THEME_STORAGE_KEY = 'rdwiki-theme';

function getPreferredTheme(): Theme {
  if (typeof window === 'undefined') return 'light';

  const saved = readLocalStorage(THEME_STORAGE_KEY);
  if (saved === 'light' || saved === 'dark') return saved;

  return 'light';
}

function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}

export default function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>('light');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const next = getPreferredTheme();
    setTheme(next);
    applyTheme(next);
    setMounted(true);
  }, []);

  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    writeLocalStorage(THEME_STORAGE_KEY, next);
    applyTheme(next);
  };

  const dark = theme === 'dark';
  const label = dark ? '라이트 모드로 전환' : '다크 모드로 전환';
  return (
    <button type="button" className="theme" onClick={toggleTheme} disabled={!mounted}
      aria-label={label} title={label}>
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {dark ? <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19"/>
        </> : <path d="M21 14A9 9 0 1 1 10 3a8 8 0 0 0 11 11Z"/>}
      </svg>
      <style jsx>{`
        .theme { display:grid; place-items:center; width:36px; height:36px; flex:none; border-radius:50%;
          padding:0; border:1px solid var(--border); color:var(--foreground); background:var(--surface-soft); cursor:pointer; }
        .theme:hover { color:var(--accent); background:var(--accent-soft); }
        .theme:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
        @media(max-width:600px) { .theme { width:32px; height:32px; } }
      `}</style>
    </button>
  );
}
