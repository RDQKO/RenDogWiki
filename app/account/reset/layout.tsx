import type { Metadata } from 'next';
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
  title: '비밀번호 재설정 | RDWIKI',
};
export default function ResetLayout({ children }: { children: React.ReactNode }) {
  return children;
}
