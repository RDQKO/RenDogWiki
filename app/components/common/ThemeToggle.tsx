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

  return (
    <>
      <label
        className="wiki-theme-switch"
        aria-label={theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환'}
        title={theme === 'dark' ? '라이트 모드' : '다크 모드'}
      >
        <input
          type="checkbox"
          checked={theme === 'dark'}
          onChange={toggleTheme}
          disabled={!mounted}
        />
        <span className="wiki-theme-slider">
          <svg className="wiki-theme-sun" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="4" fill="#fff9dd" stroke="currentColor" strokeWidth="1.5" />
            <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
              stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </span>
      </label>

      <style jsx>{`
        .wiki-theme-switch {
          display: block;
          --width-of-switch: 3.5em;
          --height-of-switch: 2em;
          --size-of-icon: 1.4em;
          --slider-offset: 0.3em;
          position: relative;
          width: var(--width-of-switch);
          height: var(--height-of-switch);
          flex-shrink: 0;
          user-select: none;
        }

        .wiki-theme-switch input {
          opacity: 0;
          width: 0;
          height: 0;
          position: absolute;
        }

        .wiki-theme-slider {
          position: absolute;
          cursor: pointer;
          inset: 0;
          background: linear-gradient(145deg, #fafcf7, #eef4e7);
          transition: 0.4s;
          border-radius: 999px;
          box-shadow:
            inset 0 0 0 1px rgba(116, 151, 93, 0.2),
            0 2px 8px rgba(53, 85, 42, 0.08);
        }

        .wiki-theme-slider::before {
          position: absolute;
          content: '';
          height: var(--size-of-icon);
          width: var(--size-of-icon);
          border-radius: 999px;
          left: var(--slider-offset);
          top: 50%;
          transform: translateY(-50%);
          background: radial-gradient(circle at 30% 25%, #fff5bc 0%, #d9e9ac 38%, #abd080 72%, #78a85a 100%);
          box-shadow: inset 0 1px 2px #ffffffe0, inset 0 -2px 3px #4d713a33, 0 2px 5px #58783c29;
          transition: 0.4s;
        }

        .wiki-theme-sun {
          position: absolute;
          z-index: 1;
          left: var(--slider-offset);
          top: 50%;
          width: var(--size-of-icon);
          height: var(--size-of-icon);
          padding: 3px;
          box-sizing: border-box;
          transform: translateY(-50%);
          color: #527842;
          pointer-events: none;
          transition: left 0.4s, opacity 0.18s;
        }

        .wiki-theme-switch:hover input:not(:checked) + .wiki-theme-slider::before {
          filter: brightness(1.04);
        }

        .wiki-theme-switch input:checked + .wiki-theme-slider {
          background: #303136;
        }

        .wiki-theme-switch input:checked + .wiki-theme-slider::before {
          left: calc(
            100% - (var(--size-of-icon) + var(--slider-offset))
          );
          background: #303136;
          box-shadow:
            inset -3px -2px 5px -2px #8983f7,
            inset -10px -4px 0 0 #a3dafb;
        }

        .wiki-theme-switch input:checked + .wiki-theme-slider .wiki-theme-sun {
          left: calc(100% - (var(--size-of-icon) + var(--slider-offset)));
          opacity: 0;
        }

        .wiki-theme-switch input:focus-visible + .wiki-theme-slider {
          outline: 2px solid #6b9e58;
          outline-offset: 2px;
        }

        .wiki-theme-switch input:disabled + .wiki-theme-slider {
          cursor: default;
          opacity: 0.9;
        }

        @media (prefers-reduced-motion: reduce) {
          .wiki-theme-slider, .wiki-theme-slider::before, .wiki-theme-sun { transition: none; }
        }
      `}</style>
    </>
  );
}
