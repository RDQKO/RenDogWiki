import Link from 'next/link';
import { tools } from './_lib/tools';

function Leaf() {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" fill="currentColor">
      <path
        d="M33 33C22 29 14 20 8 8"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="M14 19C3 20 1 11 2 7c9 0 15 4 12 12ZM18 24c-3-10 2-16 7-17 5 8 1 16-7 17Zm7 6c-9 4-14 0-16-5 8-5 14-4 16 5Zm3 1c-1-9 3-13 9-14 2 7-1 13-9 14Z" />
    </svg>
  );
}

export default function Home() {
  return (
    <>
      <div className="rc-banner">
        <h1>
          <Leaf />
          RDCalc
          <Leaf />
        </h1>
      </div>
      <div className="rc-line rc-heading">
        <h2>계산기 모음</h2>
        <a href="/wiki?id=274" target="_blank" rel="noopener noreferrer" aria-label="위키 시세표 (새 탭)">
          위키 시세표 ↗
        </a>
      </div>
      <div className="rc-cards">
        {tools.map((t) => (
          <Link key={t.id} href={'/calc/' + t.id} prefetch={false}>
            <div className="rc-art" style={{ backgroundImage: 'url(' + t.banner + ')' }} />
            <div className="rc-cardtext">
              <h3>
                {t.title}
                <span aria-hidden>→</span>
              </h3>
              <p>{t.desc}</p>
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
