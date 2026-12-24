import { requireRole } from '@lib/requireRole';
import { redirect } from 'next/navigation';
import Editor from './Editor';
import './admin.css';
export const metadata = { title: '계산기 관리', robots: { index: false, follow: false } };
export default async function Manage() {
  const auth = await requireRole(['admin']);
  if (!auth.ok) redirect(auth.status === 401 ? '/login?next=/calc/manage' : '/calc');
  return <div className="rd-calc-admin"><Editor /></div>;
}
