import Link from 'next/link';
import { categoryImages } from '@/components/home/homeImages';
import { tools } from './_lib/tools';
export default function Home() {
  return (
    <>
      <div className="rc-banner">
        <div>
          <h1>렌독 계산기</h1>
          <p>
            강화석부터 사냥 수익까지
            <br />
            렌독 RPG에 필요한 계산을 한곳에서.
          </p>
        </div>
      </div>
      <div className="rc-line rc-heading">
        <h2>계산기 모음</h2>
        <Link href="/wiki?id=274">위키 시세표 ↗</Link>
      </div>
      <div className="rc-cards">
        {tools.map((t) => (
          <Link key={t.id} href={'/calc/' + t.id} prefetch={false}>
            <div className="rc-art" style={{ backgroundImage: 'url(' + categoryImages[t.art].src + ')' }} />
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
