// =============================================
// File: app/verify/[token]/page.tsx
// =============================================
/**
 * 이메일 인증 페이지 (동적 라우트)
 * - [token] URL 파라미터로 인증 API 호출
 * - 성공/실패/로딩 상태 관리 및 메시지
 * - 성공 시 3초 후 /login 자동 이동
 */

'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import WikiHeader from '@/components/common/Header';
import styles from '@/components/auth/accountRecovery.module.css';

export default function VerifyPage() {
  const params = useParams<{ token: string }>();
  // 인증 상태: 로딩/성공/실패
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('');
  const router = useRouter();

  /**
   * mount 또는 토큰 변경 시 인증 시도
   * - /api/verify/[token] GET
   * - 성공: 3초 후 /login 이동
   * - 실패: 에러 메시지 노출
   */
  useEffect(() => {
    const verify = async () => {
      const res = await fetch(`/api/verify/${params.token}`);
      const data = await res.json();

      if (res.ok) {
        setStatus('success');
        setMessage(data.message || '인증 성공!');
        setTimeout(() => router.push('/login'), 3000);
      } else {
        setStatus('error');
        setMessage(data.error || '인증 실패');
      }
    };
    verify();
  }, [params.token, router]);

  // --- UI ---
  return (
    <div className={styles.accountPage}>
      <WikiHeader user={null} />
      <main className={styles.resetMain}>
        <section className={styles.resetCard}>
          <h1>이메일 인증</h1>
          <p role={status === 'error' ? 'alert' : 'status'}>
            {status === 'loading' ? '처리 중입니다…' : message}
          </p>
          {status === 'success' && <p>잠시 후 로그인 페이지로 이동합니다.</p>}
          {status === 'error' && (
            <div className={styles.resetLinks}>
              <Link href="/login" className="rd-btn primary" prefetch={false}>로그인으로 돌아가기</Link>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
