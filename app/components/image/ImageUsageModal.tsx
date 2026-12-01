'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ModalCard } from '@/components/common/Modal';
import styles from './imageManager.module.css';
type Usage = { kind: string; id: string; name: string; href: string };
const labels: Record<string, string> = {
  document: '문서',
  category: '분류 아이콘',
  npc: 'NPC',
  village: '마을',
  head: '머리 찾기',
  faq: 'FAQ',
};
export default function ImageUsageModal({
  imageId,
  onClose,
}: {
  imageId: number;
  onClose: () => void;
}) {
  const [items, setItems] = useState<Usage[]>([]),
    [total, setTotal] = useState(0),
    [next, setNext] = useState<number | null>(null),
    [name, setName] = useState(''),
    [scope, setScope] = useState(''),
    [error, setError] = useState(''),
    [loaded, setLoaded] = useState(false),
    [loading, setLoading] = useState(true),
    [more, setMore] = useState(false),
    [reload, setReload] = useState(0);
  const generation = useRef(0);
  useEffect(() => {
    const controller = new AbortController(),
      current = ++generation.current;
    setLoading(true);
    setLoaded(false);
    setMore(false);
    setError('');
    setItems([]);
    setNext(null);
    void fetch(`/api/image/${imageId}/usage${reload ? '?fresh=1' : ''}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error);
        if (controller.signal.aborted || current !== generation.current) return;
        setItems(data.items);
        setName(data.name);
        setTotal(data.total ?? data.items.length);
        setNext(data.nextOffset ?? null);
        setScope(data.scope || '');
        setLoaded(true);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message || '사용처를 확인하지 못했습니다.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [imageId, reload]);
  const loadMore = async () => {
    if (next === null || more) return;
    setMore(true);
    const current = generation.current;
    try {
      const r = await fetch(`/api/image/${imageId}/usage?offset=${next}`, { cache: 'no-store' }),
        data = await r.json();
      if (!r.ok) throw new Error(data.error);
      if (current === generation.current) {
        setItems((old) => [...old, ...data.items]);
        setNext(data.nextOffset);
        setTotal(data.total);
      }
    } catch (e) {
      if (current === generation.current)
        setError(e instanceof Error ? e.message : '더 불러오지 못했습니다.');
    } finally {
      if (current === generation.current) setMore(false);
    }
  };
  return (
    <ModalCard
      open
      onClose={onClose}
      title="미디어 사용처"
      width={580}
      actions={
        <>
          <button className="rd-btn secondary" type="button" onClick={onClose}>
            닫기
          </button>
          <button
            className="rd-btn primary"
            type="button"
            disabled={loading}
            onClick={() => setReload((v) => v + 1)}
          >
            다시 조회
          </button>
        </>
      }
    >
      {loading ? (
        <p role="status" className={styles.usageLoading}>
          교체 전 이미지와 추가 이미지까지 사용처를 확인하고 있습니다…
        </p>
      ) : loaded ? (
        <>
          <div className={styles.usageSummary} data-empty={total ? undefined : 'true'}>
            <p className={styles.usageName}>{name}</p>
            <p className={styles.usageCount}>
              {total
                ? `${total}곳에서 사용 중입니다.`
                : '확인한 범위에서 사용처가 발견되지 않았습니다.'}
            </p>
          </div>
          {items.length > 0 && (
          <ul className={styles.usageList}>
            {items.map((item) => (
              <li key={`${item.kind}:${item.id}`}>
                <span>{labels[item.kind] || item.kind}</span>
                <Link prefetch={false} href={item.href} target="_blank" rel="noreferrer">
                  {item.name} ↗
                </Link>
              </li>
            ))}
          </ul>
          )}
          {next !== null && (
            <button
              className={`rd-btn secondary ${styles.usageMore}`}
              type="button"
              disabled={more}
              onClick={() => void loadMore()}
            >
              {more ? '불러오는 중…' : `더 보기 (${items.length}/${total})`}
            </button>
          )}
          <div className={styles.usageNotes}>
            <p className={styles.note}>{scope}</p>
            <p className={styles.note}>
              조회 결과는 최대 30초 동안 재사용합니다. 최신 변경 사항은 ‘다시 조회’로 확인할 수
              있습니다.
            </p>
          </div>
        </>
      ) : null}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </ModalCard>
  );
}
