'use client';
import { useAuth } from '@/components/auth/AuthProvider';
import WikiHeader from '@/components/common/Header';
import styles from '@/components/wiki/revisionWorkflow.module.css';
import RevisionRequestsPanel from '@/components/wiki/RevisionRequestsPanel';
export default function RevisionManagerPage() {
  const { user } = useAuth();
  return (
    <>
      <WikiHeader user={user} />
      <main className={styles.manager}>
        <RevisionRequestsPanel manage />
      </main>
    </>
  );
}
