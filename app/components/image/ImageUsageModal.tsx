'use client';
import { useEffect, useState } from 'react';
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
    [name, setName] = useState(''),
    [scope, setScope] = useState(''),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true),
    [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    void fetch(`/api/image/${imageId}/usage`, { cache: 'no-store', signal: controller.signal })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        if (controller.signal.aborted) return;
        setItems(d.items);
        setName(d.name);
        setScope(d.scope || '');
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message || '사용처를 확인하지 못했습니다.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [imageId, reload]);
  return (
    <ModalCard
      open
      onClose={onClose}
      title="미디어 사용처"
      width={580}
      actions={
        <button className="rd-btn secondary" type="button" onClick={onClose}>
          닫기
        </button>
      }
    >
      {loading ? (
        <p role="status">교체 전 이미지와 추가 이미지까지 사용처를 확인하고 있습니다…</p>
      ) : error ? (
        <p role="alert">
          {error}
          <button
            type="button"
            className="rd-btn secondary"
            onClick={() => setReload((v) => v + 1)}
          >
            다시 확인
          </button>
        </p>
      ) : (
        <>
          <p className={styles.usageName}>{name}</p>
          <p>
            {items.length
              ? `${items.length}곳에서 사용 중입니다.`
              : '확인한 범위에서 사용처가 발견되지 않았습니다.'}
          </p>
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
          <p className={styles.note}>{scope}</p>
        </>
      )}
    </ModalCard>
  );
}
