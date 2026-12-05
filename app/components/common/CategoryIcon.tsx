import type { SiteCategoryKey } from '@/wiki/lib/siteNavigation';

/** Shared illustrated icons keep distinct item colors in cards and the header. */
export default function CategoryIcon({ kind, size = 32, className }: { kind: SiteCategoryKey; size?: number; className?: string }) {
  const shapes = {
    guide: <><path fill="#e2ac44" d="M4 7c4-2 8-2 12 1 4-3 8-3 12-1v21c-4-2-8-2-12 0-4-2-8-2-12 0Z"/><path fill="#fff1ca" d="M7 5c3-1 6 0 9 2 3-2 6-3 9-2v20c-3-1-6 0-9 2-3-2-6-3-9-2Z"/><path d="M16 7v20M10 10l3 1m-3 4 3 1m7-5 2-1m-2 6 2-1" fill="none"/><path fill="#35a9ba" stroke="#287c87" d="M20 5h3v10l-1.5-1-1.5 1Z"/></>,
    server: <><path fill="#fff0ca" d="M7 5h20v23H7Z"/><path fill="#5aa4db" d="M5 4h20v3H5ZM5 26h22v3H5Z"/><path d="m10 11 2 2 3-4m-5 10 2 2 3-4m3-6h6m-6 8h6" fill="none"/><path fill="#e79f47" d="m25 3 3 3-3 3-3-3Z"/></>,
    content: <><path fill="#b0a2c9" d="M5 9h22v19H5Z"/><path fill="#ded3ec" d="M3 4h5v5h3V4h10v5h3V4h5v12H3Z"/><path fill="#a65bea" d="M11 28V17a5 5 0 0 1 10 0v11Z"/><path fill="#e5b8ff" d="M15 28V18a1 1 0 0 1 2 0v10Z"/><path d="M6 18h3m14 0h3M6 23h3m14 0h3" fill="none"/></>,
    growth: <><path fill="#b6c5d0" d="M5 7h24l-5 7h-7v6H9v-6L3 11V7Z"/><path fill="#7a8d9e" d="M10 20h12l3 7H7Z"/><path d="M8 29h17M8 10h16" fill="none"/><path fill="#ffcb40" d="m23 2 1 3 4 1-4 1-1 3-1-3-3-1 3-1Z" strokeWidth="1"/></>,
    trading: <><path fill="#20c879" d="m16 3 10 8-2 12-8 7-8-7-2-12Z"/><path fill="#8ff0af" d="m16 3 4 10-4 17-4-17Z"/><path d="M6 11h20M8 23l4-10h8l4 10" fill="none"/></>,
    items: <><path fill="#38d5e7" d="m25 3 4 1-1 6-12 13-6-6 12-13Z"/><path fill="#6486ac" d="m8 15 10 10-3 3L5 18Z"/><path fill="#af7448" d="m8 21 4 4-5 5-4-4Z"/><path d="m14 18 10-10" fill="none"/></>,
    quests: <><path fill="#ffe9ad" d="M7 5h18v23H7Z"/><path fill="#d79e54" d="M7 3a3 3 0 0 0 0 6h19a3 3 0 0 1 0-6Zm0 20a3 3 0 0 0 0 6h18"/><path d="M13 12h8m-8 5h8m-8 5h5" fill="none"/><path fill="#d84943" d="M9 11h1v1H9Zm0 5h1v1H9Zm0 5h1v1H9Z" stroke="none"/><circle fill="#e85c53" stroke="#ad443c" cx="23" cy="23" r="3.4"/></>,
    collection: <><path fill="#4784d2" d="M5 5h21v24H5Z"/><path fill="#fff0d1" d="M8 3h18v24H8Z"/><path fill="#416bb4" d="M3 5h5v24H3Z"/><path fill="#c390e4" d="m16 10 6 3v7l-6 3-4-4v-6Z"/><path d="M13 9h9M13 24h10" fill="none"/></>,
    prices: <><ellipse fill="#ffd54a" cx="12" cy="24" rx="9" ry="4"/><path fill="#e6a222" d="M3 20v4c0 5 18 5 18 0v-4Z"/><ellipse fill="#ffe77b" cx="12" cy="20" rx="9" ry="4"/><path fill="#edb029" d="M14 9v6c0 5 15 5 15 0V9Z"/><ellipse fill="#ffe174" cx="21.5" cy="9" rx="7.5" ry="4"/><path d="M7 24h9m2-11h7" fill="none"/></>,
  };
  const outlines = { guide: '#82623a', server: '#486c8c', content: '#655078', growth: '#495b67', trading: '#1d7149', items: '#2f637f', quests: '#86613c', collection: '#3d5791', prices: '#9d6d21' };
  return <svg className={className} width={size} height={size} viewBox="0 0 32 32" fill="none" stroke={outlines[kind]} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" data-category-icon={kind}>{shapes[kind]}</svg>;
}

