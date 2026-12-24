import { notFound } from 'next/navigation';
import Review from './Review';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

export default function DesignReviewPage() {
  if (process.env.NODE_ENV === 'production' && process.env.VERCEL_ENV !== 'preview') notFound();
  return <Review />;
}
