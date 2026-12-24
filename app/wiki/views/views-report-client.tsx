'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import WikiHeader from '@/components/common/Header';
import styles from './report.module.css';

// WikiPageInner에서도 쓰는 트리 빌더(파일은 "수정 금지"지만 import는 OK)
import { buildCategoryTree } from '@/wiki/lib/buildCategoryTree';

type ViewBreakdown = {
  total: number;
  category: number;
  search: number;
  link: number;
  other: number;
};

type CategoryNode = {
  id: number;
  name: string;
  parent_id?: number | null;
  children?: CategoryNode[];
};

type DocumentRow = {
  id: number;
  title: string;
  path: string | number; // 카테고리 id(루트는 0)
};

type BootstrapResponse = {
  categories: any[];
  documents: any[];
  featured?: any;
};

type RangeKey = 'total' | 'day' | 'week';

function withTs(url: string) {
  return url + (url.includes('?') ? '&' : '?') + '_ts=' + Date.now();
}

export default function ViewsReportClient() {
  const { user } = useAuth();
  const [range, setRange] = useState<RangeKey>('week');
  const [query, setQuery] = useState('');

  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [categoryNameById, setCategoryNameById] = useState<Record<number, string>>({});
  const [categoryIdToPathMap, setCategoryIdToPathMap] = useState<Record<number, number[]>>({});
  const [viewsMap, setViewsMap] = useState<Map<number, ViewBreakdown>>(new Map());

  const [bootstrapLoading, setBootstrapLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(true);

  const loading = bootstrapLoading || statsLoading;

  // 1) bootstrap 로드 (문서/카테고리)
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        setBootstrapLoading(true);

        const r = await fetch(withTs('/api/bootstrap'), {
          cache: 'no-store',
        });
        if (!r.ok) throw new Error('bootstrap failed');

        const data: BootstrapResponse = await r.json();

        const docs: DocumentRow[] = Array.isArray(data?.documents)
          ? data.documents.map((doc: any) => ({
              id: Number(doc?.id),
              title: String(doc?.title ?? ''),
              path: doc?.path ?? 0,
            }))
          : [];

        const tree = buildCategoryTree(
          Array.isArray(data?.categories) ? data.categories : []
        ) as CategoryNode[];

        const nextCategoryNameById: Record<number, string> = {};
        const nextCategoryIdToPathMap: Record<number, number[]> = {};

        const walk = (nodes: CategoryNode[], parentPath: number[] = []) => {
          for (const node of nodes) {
            const currentPath = [...parentPath, node.id];
            nextCategoryNameById[node.id] = node.name;
            nextCategoryIdToPathMap[node.id] = currentPath;

            if (Array.isArray(node.children) && node.children.length > 0) {
              walk(node.children, currentPath);
            }
          }
        };

        walk(tree);

        if (cancelled) return;

        setDocuments(docs);
        setCategoryNameById(nextCategoryNameById);
        setCategoryIdToPathMap(nextCategoryIdToPathMap);
      } catch (e) {
        console.error('[views report] bootstrap failed', e);

        if (cancelled) return;

        setDocuments([]);
        setCategoryNameById({});
        setCategoryIdToPathMap({});
      } finally {
        if (!cancelled) setBootstrapLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // 2) range별 조회수 로드
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        setStatsLoading(true);

        const r = await fetch(withTs(`/api/view/stats?range=${range}`), {
          cache: 'no-store',
        });
        if (!r.ok) throw new Error('stats failed');

        const data = await r.json();
        const m = new Map<number, ViewBreakdown>();

        for (const it of data?.items || []) {
          const id = Number(it?.documentId);
          if (!Number.isFinite(id) || id <= 0) continue;

          m.set(id, {
            total: Number(it?.views ?? 0),
            category: Number(it?.categoryViews ?? 0),
            search: Number(it?.searchViews ?? 0),
            link: Number(it?.linkViews ?? 0),
            other: Number(it?.otherViews ?? 0),
          });
        }

        if (cancelled) return;
        setViewsMap(m);
      } catch (e) {
        console.error('[views report] stats failed', e);
        if (!cancelled) setViewsMap(new Map());
      } finally {
        if (!cancelled) setStatsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [range]);

  // 3) 문서별 “소속 카테고리 이름(경로)” 만들기
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();

    const makeBreadcrumb = (doc: DocumentRow) => {
      const raw = doc.path;
      const cid = /^\d+$/.test(String(raw)) ? Number(raw) : NaN;

      if (!Number.isFinite(cid) || cid === 0) return '루트';

      const p = categoryIdToPathMap[cid] || [cid];
      const names = p.map((id) => categoryNameById[id]).filter(Boolean);

      if (!names.length) return `카테고리#${cid}`;
      return names.join(' > ');
    };

    const merged = documents.map((d) => {
      const stat = viewsMap.get(d.id) ?? {
        total: 0,
        category: 0,
        search: 0,
        link: 0,
        other: 0,
      };

      return {
        documentId: d.id,
        title: d.title || `(제목없음 #${d.id})`,
        category: makeBreadcrumb(d),
        views: stat.total,
        categoryViews: stat.category,
        searchViews: stat.search,
        linkViews: stat.link,
        otherViews: stat.other,
      };
    });

    const nonZero = merged.filter((r) => r.views > 0);

    const filtered = !q
      ? nonZero
      : nonZero.filter((r) => {
          return (
            r.title.toLowerCase().includes(q) ||
            r.category.toLowerCase().includes(q) ||
            String(r.documentId).includes(q)
          );
        });

    filtered.sort((a, b) => {
      if (b.views !== a.views) return b.views - a.views;
      return a.title.localeCompare(b.title, 'ko');
    });

    return filtered;
  }, [documents, viewsMap, query, categoryIdToPathMap, categoryNameById]);

  return (
    <div className={styles.page}>
      <WikiHeader user={user} />
      <main className={styles.report}>
        <h1>문서 조회수 통계</h1>
        <div className={styles.tools}>
          <RangeSwitch value={range} onChange={setRange} />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="문서 조회수 검색"
            placeholder="문서 제목, 카테고리, 문서 ID 검색"
          />
          <span>총 {rows.length.toLocaleString()}건</span>
        </div>
        <div className={styles.tableFrame}>
          <table aria-label="문서별 조회수">
            <thead>
              <tr>
                <th>문서 ID</th>
                <th>문서 제목</th>
                <th>소속 카테고리</th>
                <th>전체</th>
                <th>카테고리</th>
                <th>검색</th>
                <th>하이퍼링크</th>
                <th>기타</th>
              </tr>
            </thead>
            <tbody>
              {loading || !rows.length ? (
                <tr>
                  <td colSpan={8}>{loading ? '로딩 중…' : '표시할 데이터가 없습니다.'}</td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.documentId}>
                    <td>{r.documentId}</td>
                    <td>{r.title}</td>
                    <td>{r.category}</td>
                    <td>{r.views.toLocaleString()}</td>
                    <td>{r.categoryViews.toLocaleString()}</td>
                    <td>{r.searchViews.toLocaleString()}</td>
                    <td>{r.linkViews.toLocaleString()}</td>
                    <td>{r.otherViews.toLocaleString()}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}

function RangeSwitch({
  value,
  onChange,
}: {
  value: RangeKey;
  onChange: (v: RangeKey) => void;
}) {
  const items: { key: RangeKey; label: string }[] = [
    { key: 'total', label: '총합' },
    { key: 'day', label: '일간' },
    { key: 'week', label: '주간' },
  ];

  return (
    <div className={styles.range} role="group" aria-label="조회 기간">
      {items.map((it) => (
        <button
          key={it.key}
          type="button"
          onClick={() => onChange(it.key)}
          aria-pressed={value === it.key}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}
