'use client';

import { useEffect, useRef, useState } from 'react';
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
  const previous = useRef<boolean | undefined>(undefined);
  useEffect(() => {
    if (!admin) { previous.current = undefined; return; }
    if (!status) return;
    // An open reader may still hold the other public version after an admin toggle.
    if (previous.current !== undefined && previous.current !== status.enabled) window.location.reload();
    previous.current = status.enabled;
  }, [admin, status]);

  const [requested, request] = useState<number | null>(null);
  const [latest, setLatest] = useState<{ id: number; content: Descendant[] }>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    request(available ? id : null);
    setLatest(undefined);
    setFailed(false);
  }, [id, available]);

  useEffect(() => {
    if (!available || !id || requested !== id) return;
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch(endpoint + '?version=after&id=' + id, { signal: controller.signal, cache: 'no-store' });
        if (controller.signal.aborted) return;
        if ([401, 403, 404].includes(res.status)) { setStatus(undefined); return; }
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (data.id !== id || !Array.isArray(data.content)) throw new Error();
        if (!controller.signal.aborted) setLatest(data);
      } catch {
        if (!controller.signal.aborted) { request(null); setFailed(true); }
      }
    }
    void load();
    return () => controller.abort();
  }, [id, requested, available, setStatus, status]);

  const content = available && latest?.id === id && requested === id ? latest.content : null;
  const loading = requested === id && !content;
  const controls = available && (
    <div className={styles.box}>
      <div className={styles.switch} role="group" aria-label="문서 버전" aria-busy={loading}>
        <button type="button" aria-pressed={!content} title="12월 25일 수정 전 원본"
          onClick={() => { setLatest(undefined); request(null); setFailed(false); }}>수정 전</button>
        <button type="button" aria-pressed={!!content} disabled={loading} title="에디터에서 마지막으로 저장한 본문"
          onClick={() => { setFailed(false); request(id); }}>{loading ? '조회 중' : '수정 후'}</button>
      </div>
      {failed && <small role="alert">최신 본문을 불러오지 못했어요. 다시 시도해 주세요.</small>}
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
    if (busy || !confirm(enabled ? '검토를 종료하고 마지막으로 저장한 본문을 모든 이용자에게 공개할까요?' : '수정 전 본문을 모든 이용자에게 다시 표시하고 관리자 비교를 켤까요?')) return;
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
    <p>{enabled ? '관리자는 수정 후 본문이 기본으로 열리며 수정 전 본문으로 전환할 수 있습니다. 일반 이용자에게는 수정 전 본문이 보입니다. 비교를 종료하면 저장된 최신 본문이 전체 공개됩니다.' : '최신 본문이 전체 공개 중입니다. 비교를 다시 켜면 검토 대상 문서는 모두에게 수정 전 본문으로 보입니다.'}</p>
    <button className="rd-btn secondary" disabled={busy} onClick={change} type="button">
      {enabled ? '문서 비교 종료 및 최신 본문 공개' : '문서 비교 다시 켜기'}
    </button>
    {error && <p role="alert">설정을 변경하지 못했습니다. 새로고침 후 다시 확인해 주세요.</p>}
  </section>;
}
