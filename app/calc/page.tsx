import Link from 'next/link';
import { tools } from './_lib/tools';
export default function Home() {
  return (
    <>
      <div className="rc-banner">
        <h1>렌독 계산기</h1>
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
