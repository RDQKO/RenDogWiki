import Link from 'next/link';
import { Icon, Amount } from './_parts/shared';
import { unit } from './_lib/engine';
import { tools } from './_lib/tools';
export default function Home() {
  return (
    <>
      <div className="rc-banner">
        <div>
          <h1>렌독 계산기</h1>
          <p>강화석 축약식 예시</p>
          <div className="rc-example">
            <span>
              <Icon name="7강 강화석" />
              7강 1개
            </span>
            <span>+</span>
            <span>
              <Icon name="6강 강화석" />
              6강 2개
            </span>
            <span>→</span>
            <strong>
              <Amount total={unit(7) + 2 * unit(6)} />
            </strong>
          </div>
        </div>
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
