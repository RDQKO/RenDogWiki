import { notFound } from 'next/navigation';
import { requireRole } from '@/wiki/lib/requireRole';
import { publicationTarget } from '@/wiki/lib/publicationConfig';
import PublicationPanel from './PublicationPanel';

export const dynamic = 'force-dynamic';

export default async function PublicationsPage() {
  const target = publicationTarget();
  if (!target || !(await requireRole(['admin'])).ok) notFound();
  return <PublicationPanel channel={target.channel} />;
}
