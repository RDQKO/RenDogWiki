import { createWikiDocumentHref } from './wikiDocumentLinks';

export const SITE_CATEGORIES = [
  { key: 'guide', title: '가이드', description: '시작하기 · 차수별 성장', categoryId: 32 },
  { key: 'server', title: '서버 안내', description: '규칙 · 조작 · 편의 기능', categoryId: 87 },
  { key: 'content', title: '컨텐츠', description: '던전 · 보스 · 레이드', categoryId: 34 },
  { key: 'growth', title: '성장 · 강화', description: '전직 · 장비 · 강화', categoryId: 88 },
  { key: 'trading', title: '거래 · 상점', description: '거래 방법 · 상점 안내', categoryId: 89 },
  { key: 'items', title: '아이템', description: '무기 · 방어구 · 재료', categoryId: 31 },
  { key: 'quests', title: '퀘스트', description: '진행 방법 · 퀘스트 정보', categoryId: 27 },
  { key: 'collection', title: '도감', description: '아이템 수집 · 등록 · 보상', categoryId: null, directDocumentId: 207 },
  { key: 'prices', title: '시세표', description: '아이템별 거래 시세', categoryId: 38 },
] as const;

export type SiteCategoryKey = (typeof SITE_CATEGORIES)[number]['key'];
export type SiteCategoryLink = {
  key: SiteCategoryKey;
  title: string;
  description: string;
  categoryId: number | null;
  documentId: number | null;
  href: string;
};
export type SiteNavigationRow = {
  category_id: number | string | null;
  document_id: number | string | null;
};

export const HEADER_CATEGORY_KEYS: readonly SiteCategoryKey[] = ['guide', 'content', 'items', 'quests', 'collection'];

export function resolveSiteCategoryLinks(rows: SiteNavigationRow[]): SiteCategoryLink[] {
  return SITE_CATEGORIES.map(definition => {
    const row = rows.find(item => definition.categoryId === null
      ? item.category_id === null && Number(item.document_id) === definition.directDocumentId
      : Number(item.category_id) === definition.categoryId);
    const id = Number(row?.document_id);
    const documentId = Number.isSafeInteger(id) && id > 0 ? id : null;
    return { ...definition, documentId, href: documentId ? createWikiDocumentHref(documentId) : '/wiki' };
  });
}

