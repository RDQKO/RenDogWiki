import type { Metadata } from 'next';
import Header from './_parts/Header';
import './calc.css';
export const metadata: Metadata = {
  title: { absolute: '렌독 계산기', template: '%s | 렌독 계산기' },
  description: '렌독 RPG 강화석, 무기 초월, 사냥과 아이템 효율 계산기',
  alternates: { canonical: '/calc' },
  openGraph: { title: '렌독 계산기', url: '/calc', images: ['/calc/workshop.webp'] },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="rdc">
      <Header />
      <main className="rc-main">{children}</main>
    </div>
  );
}
