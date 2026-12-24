'use client';

import { useEffect, useState } from 'react';
import type { Descendant } from 'slate';
import styles from './DocumentReview.module.css';

const endpoint = '/api/manage/document-review';
const channel = 'rdwiki:review:20261225';
type Status = { enabled: boolean; ready: boolean; ids: number[] };

function useStatus(admin: boolean) {
  const [status, setStatus] = useState<Status>();
  useEffect(() => {
    if (!admin) { setStatus(undefined); return; }
    let pending: AbortController | undefined;
    const refresh = async () => {
      if (document.hidden) return;
      pending?.abort();
      const controller = pending = new AbortController();
      try {
        const res = await fetch(endpoint, { cache: 'no-store', signal: controller.signal });
        const data = res.ok ? await res.json() : undefined;
        if (!controller.signal.aborted) setStatus(data);
      } catch {
        if (!controller.signal.aborted) setStatus(undefined);
      }
    };
    const bus = typeof BroadcastChannel === 'function' ? new BroadcastChannel(channel) : null;
    bus?.addEventListener('message', refresh);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('pageshow', refresh);
    void refresh();
    return () => {
      pending?.abort();
      bus?.close();
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('pageshow', refresh);
    };
  }, [admin]);
  return { status, setStatus };
}

export function useDocumentReview(admin: boolean, id: number | null) {
  const { status, setStatus } = useStatus(admin);
  const available = !!(admin && id && status?.enabled && status.ids.includes(id));
  const [requested, request] = useState<number | null>(null);
  const [original, setOriginal] = useState<{ id: number; content: Descendant[] }>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    request(null);
    setOriginal(undefined);
    setFailed(false);
  }, [id, available]);

  useEffect(() => {
    if (!available || !id || requested !== id) return;
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch(endpoint + '?id=' + id, { signal: controller.signal, cache: 'no-store' });
        if (controller.signal.aborted) return;
        if ([401, 403, 404].includes(res.status)) { setStatus(undefined); return; }
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (data.id !== id || !Array.isArray(data.content)) throw new Error();
        if (!controller.signal.aborted) setOriginal(data);
      } catch {
        if (!controller.signal.aborted) { request(null); setFailed(true); }
      }
    }
    void load();
    return () => controller.abort();
  }, [id, requested, available, setStatus]);

  const content = available && original?.id === id && requested === id ? original.content : null;
  const loading = requested === id && !content;
  const controls = available && (
    <div className={styles.box}>
      <div className={styles.switch} role="group" aria-label="문서 버전" aria-busy={loading}>
        <button type="button" aria-pressed={!!content} disabled={loading} title="12월 25일 수정 전 원본"
          onClick={() => { setFailed(false); request(id); }}>{loading ? '조회 중' : '수정 전'}</button>
        <button type="button" aria-pressed={!content} title="현재 위키 문서"
          onClick={() => { setOriginal(undefined); request(null); setFailed(false); }}>수정 후</button>
      </div>
      {failed && <small role="alert">원본을 불러오지 못했어요. 다시 시도해 주세요.</small>}
    </div>
  );
  return { content, controls };
}

export function ReviewSettings() {
  const { status, setStatus } = useStatus(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  if (!status?.ready) return null;
  const enabled = status.enabled;
  async function change() {
    if (busy || !confirm(enabled ? '모든 관리자에게서 비교 스위치를 숨길까요? 보관한 원본은 유지됩니다.' : '관리자에게 비교 스위치를 다시 표시할까요?')) return;
    setBusy(true);
    setError(false);
    try {
      const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !enabled }) });
      if (!res.ok || (await res.json()).enabled !== !enabled) throw new Error();
      setStatus({ ready: true, enabled: !enabled, ids: [] });
      if (typeof BroadcastChannel === 'function') {
        const bus = new BroadcastChannel(channel);
        bus.postMessage('refresh');
        bus.close();
      }
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  return <section>
    <strong>12월 25일 문서 비교 · {enabled ? '사용 중' : '종료됨'}</strong>
    <p>관리자만 문서에서 수정 전과 수정 후를 전환할 수 있습니다. 비교를 종료해도 원본과 현재 문서는 유지됩니다.</p>
    <button className="rd-btn secondary" disabled={busy} onClick={change} type="button">
      {enabled ? '문서 비교 종료' : '문서 비교 다시 켜기'}
    </button>
    {error && <p role="alert">설정을 변경하지 못했습니다. 새로고침 후 다시 확인해 주세요.</p>}
  </section>;
}
