import type { SiteCategoryKey } from '@/wiki/lib/siteNavigation';

/** Small illustrated pictograms: pastel fills, dark outlines and simple game silhouettes. */
export default function CategoryIcon({ kind, size = 32, className }: { kind: SiteCategoryKey; size?: number; className?: string }) {
  const shapes = {
    guide: <><path fill="#e6efb8" d="M4 7c4-2 8-2 12 1 4-3 8-3 12-1v21c-4-2-8-2-12 0-4-2-8-2-12 0Z"/><path fill="#f9f2d5" d="M7 5c3-1 6 0 9 2 3-2 6-3 9-2v20c-3-1-6 0-9 2-3-2-6-3-9-2Z"/><path d="M16 7v20M10 10l3 1m-3 4 3 1m7-5 2-1m-2 6 2-1" fill="none"/></>,
    server: <><path fill="#f5e8bc" d="M7 5h20v23H7Z"/><path fill="#c8d7a8" d="M5 4h20v3H5ZM5 26h22v3H5Z"/><path d="m10 11 2 2 3-4m-5 10 2 2 3-4m3-6h6m-6 8h6" fill="none"/><path fill="#e5c678" d="m25 3 3 3-3 3-3-3Z"/></>,
    content: <><path fill="#c0d0ba" d="M5 9h22v19H5Z"/><path fill="#dbe4c8" d="M3 4h5v5h3V4h10v5h3V4h5v12H3Z"/><path fill="#a4b5c2" d="M11 28V17a5 5 0 0 1 10 0v11Z"/><path fill="#5d6f74" d="M15 28V18a1 1 0 0 1 2 0v10Z"/><path d="M6 18h3m14 0h3M6 23h3m14 0h3" fill="none"/></>,
    growth: <><path fill="#a9bdba" d="M5 7h24l-5 7h-7v6H9v-6L3 11V7Z"/><path fill="#829f98" d="M10 20h12l3 7H7Z"/><path d="M8 29h17M8 10h16" fill="none"/><path fill="#dec774" d="m23 2 1 3 4 1-4 1-1 3-1-3-3-1 3-1Z" strokeWidth="1"/></>,
    trading: <><path fill="#93d4ad" d="m16 3 10 8-2 12-8 7-8-7-2-12Z"/><path fill="#c9f0bc" d="m16 3 4 10-4 17-4-17Z"/><path d="M6 11h20M8 23l4-10h8l4 10" fill="none"/></>,
    items: <><path fill="#c4e2a6" d="m25 3 4 1-1 6-12 13-6-6 12-13Z"/><path fill="#8ab4a1" d="m8 15 10 10-3 3L5 18Z"/><path fill="#b49762" d="m8 21 4 4-5 5-4-4Z"/><path d="m14 18 10-10" fill="none"/></>,
    quests: <><path fill="#f7e9bc" d="M7 5h18v23H7Z"/><path fill="#c9a76d" d="M7 3a3 3 0 0 0 0 6h19a3 3 0 0 1 0-6Zm0 20a3 3 0 0 0 0 6h18"/><path d="M13 12h8m-8 5h8m-8 5h5" fill="none"/><path fill="#d4b667" d="M9 11h1v1H9Zm0 5h1v1H9Zm0 5h1v1H9Z" stroke="none"/></>,
    collection: <><path fill="#cfdfa7" d="M5 5h21v24H5Z"/><path fill="#f9edc5" d="M8 3h18v24H8Z"/><path fill="#a9c88b" d="M3 5h5v24H3Z"/><path fill="#b6db9c" d="m16 10 6 3v7l-6 3-4-4v-6Z"/><path d="M13 9h9M13 24h10" fill="none"/></>,
    prices: <><ellipse fill="#f4d875" cx="12" cy="24" rx="9" ry="4"/><path fill="#e5bd57" d="M3 20v4c0 5 18 5 18 0v-4Z"/><ellipse fill="#fae6a1" cx="12" cy="20" rx="9" ry="4"/><path fill="#e7be59" d="M14 9v6c0 5 15 5 15 0V9Z"/><ellipse fill="#f9df8e" cx="21.5" cy="9" rx="7.5" ry="4"/><path d="M7 24h9m2-11h7" fill="none"/></>,
  };
  return <svg className={className} width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="#435e49" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{shapes[kind]}</svg>;
}

