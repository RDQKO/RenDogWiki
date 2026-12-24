'use client';

import { ReviewSettings } from '@/components/wiki/DocumentReview';
import { useAuth } from '@/components/auth/AuthProvider';
import WikiHeader from '@/components/common/Header';
import { useEffect, useState } from 'react';

const labels = { images: '이미지 연결', catalog: '카테고리와 문서 목록', document: '문서 본문' };
type Kind = keyof typeof labels;
type Row = { kind: Kind; total: number; pending: number; retrying: number; oldest_pending: string | null };
type Status = { mode: 'publish' | 'serve'; status: Row[]; result?: { claimed: number } };
type Command = { action: 'drain' } | { action: 'rebuild'; kind: Kind; part: number };

async function request(command?: Command, signal?: AbortSignal): Promise<Status> {
  const response = await fetch('/api/manage/publications', {
    signal, cache: 'no-store', credentials: 'same-origin',
    ...(command && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(command) }),
  });
  const data = await response.json();
  if (!response.ok && !data.status) throw new Error('연결 설정과 관리자 권한을 확인해 주세요.');
  return data;
}

export default function PublicationPanel({ channel }: { channel: 'preview' | 'production' }) {
  const { user } = useAuth();
  const [data, setData] = useState<Status>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [kind, setKind] = useState<Kind>('images');
  const [part, setPart] = useState('');
  const pending = data?.status.reduce((sum, row) => sum + row.pending, 0) ?? 0;

  useEffect(() => {
    const controller = new AbortController();
    request(undefined, controller.signal).then(setData).catch(() => {
      if (!controller.signal.aborted) setMessage('상태를 읽지 못했습니다. 연결 설정과 권한을 확인해 주세요.');
    });
    return () => controller.abort();
  }, []);

  async function run(command?: Command) {
    setBusy(true);
    setMessage('');
    try {
      for (let batch = 0; batch < 30; batch++) {
        const next = await request(command);
        setData(next);
        if (!next.status.some(row => row.pending)) {
          setMessage('모든 변경 사항이 반영됐습니다.');
          return;
        }
        if (command?.action !== 'drain' || !next.result?.claimed || next.status.some(row => row.retrying)) break;
      }
      setMessage('대기 항목이 남아 있습니다. 처리 중이거나 재시도 시각을 기다리는 항목은 잠시 후 확인해 주세요.');
    } catch {
      setMessage('처리 결과를 확인하지 못했습니다. 연결 설정과 관리자 권한을 확인한 뒤 상태를 새로고침해 주세요.');
    } finally { setBusy(false); }
  }

  return (
    <main className="rd-admin-page rd-admin-publications">
      <WikiHeader user={user} />
      <h1 style={{ marginBottom: 8 }}>공개 데이터 갱신</h1>
      <p>{channel === 'preview' ? '미리보기' : '운영 환경'} · {data ? (data.mode === 'serve' ? '파일로 제공 중' : '파일 생성만 진행') : '상태 확인 중'}</p>
      <section>
      {data?.status.map(row => (
        <p key={row.kind} style={{ margin: '0.4rem 0' }}><strong>{labels[row.kind]}</strong><br />전체 {row.total} · 대기 {row.pending} · 재시도 {row.retrying}
          {row.oldest_pending && <><br />가장 오래된 대기 항목　{new Date(row.oldest_pending).toLocaleString('ko-KR')}</>}
        </p>
      ))}
      </section>
      <button className="rd-btn secondary" disabled={busy} onClick={() => void run()}>상태 새로고침</button>{' '}
      <button className="rd-btn primary" disabled={busy || !pending} onClick={() => void run({ action: 'drain' })}>
        대기 항목 처리
      </button>
      <p role="status" style={{ margin: '1rem 0' }}>{busy ? '처리 중입니다.' : message}</p>
      {data && <details>
        <summary>한 항목 다시 생성</summary>
        <p>DB 원본을 읽어 선택한 파일을 갱신합니다. 대기 중인 다른 항목도 함께 처리될 수 있습니다.</p>
        <form style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginTop: 14, alignItems: 'center' }} onSubmit={event => {
          event.preventDefault();
          void run({ action: 'rebuild', kind, part: kind === 'catalog' ? 0 : Number(part) });
        }}>
          <select aria-label="데이터 종류" disabled={busy} value={kind}
            onChange={event => { setKind(event.target.value as Kind); setPart(''); }}>
            {data.status.map(row => <option key={row.kind} value={row.kind}>{labels[row.kind]}</option>)}
          </select>{' '}
          {kind !== 'catalog' && <label>{kind === 'images' ? '묶음 번호(0~7)' : '문서 번호'}{' '}
            <input style={{ width: 116 }} type="number" required min={kind === 'images' ? 0 : 1} max={kind === 'images' ? 7 : 2147483647}
              value={part} onChange={event => setPart(event.target.value)} disabled={busy} />
          </label>}{' '}
          <button type="submit" className="rd-btn secondary" disabled={busy}>다시 생성</button>
        </form>
      </details>}
      {channel === 'production' && <ReviewSettings />}
    </main>
  );
}
