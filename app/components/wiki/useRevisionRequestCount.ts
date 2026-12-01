'use client';
import { useEffect, useState } from 'react';
const counts = new Map<number, { value: number; until: number }>();
export function useRevisionRequestCount(enabled: boolean, userId: number | null) {
  const [count, setCount] = useState<number | null>(null),
    [changed, setChanged] = useState(0);
  useEffect(() => {
    const invalidate = () => {
      if (userId) counts.delete(userId);
      setChanged((v) => v + 1);
    };
    window.addEventListener('rdwiki-revision-requests-changed', invalidate);
    return () => window.removeEventListener('rdwiki-revision-requests-changed', invalidate);
  }, [userId]);
  useEffect(() => {
    setCount(null);
    if (!enabled || !userId) return;
    const cached = counts.get(userId);
    if (cached && cached.until > Date.now()) {
      setCount(cached.value);
      return;
    }
    const controller = new AbortController();
    void fetch('/api/revision-requests/summary', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return;
        const data = await response.json();
        if (controller.signal.aborted || !Number.isSafeInteger(data.pending) || data.pending < 0)
          return;
        counts.set(userId, { value: data.pending, until: Date.now() + 30000 });
        if (counts.size > 8) counts.delete(counts.keys().next().value!);
        setCount(data.pending);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [enabled, userId, changed]);
  return count;
}
