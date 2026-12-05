import Image from 'next/image';

import newcomer from '../../../public/images/category-banners/newcomer-a779d8918b.webp';
import server from '../../../public/images/category-banners/server-ad7e8f51ef.webp';
import growth from '../../../public/images/category-banners/growth-9b50c559c7.webp';
import trading from '../../../public/images/category-banners/trading-d597d8332a.webp';

type BannerCategory = {
  id: number;
  document_id?: number | string | null;
  children?: BannerCategory[];
};

const banners = {
  32: { image: newcomer, alt: '뉴비 가이드: 책과 나침반이 놓인 햇살 가득한 마을 입구' },
  87: { image: server, alt: '서버 안내: 게시판과 종이 있는 초록빛 마을 광장' },
  88: { image: growth, alt: '성장 · 강화: 모루와 검, 강화 수정을 갖춘 대장간' },
  89: { image: trading, alt: '거래 · 상점: 보물 상자와 재화가 놓인 마을 시장' },
};

function findBanner(categories: BannerCategory[], documentId: number): (typeof banners)[keyof typeof banners] | null {
  for (const category of categories) {
    if (Number(category.document_id) === documentId && category.id in banners) {
      return banners[category.id as keyof typeof banners];
    }
    const nested = category.children && findBanner(category.children, documentId);
    if (nested) return nested;
  }
  return null;
}

export default function CategoryLandingBanner({
  categories,
  documentId,
}: {
  categories: BannerCategory[];
  documentId: number | null;
}) {
  const banner = documentId === null ? null : findBanner(categories, documentId);
  if (!banner) return null;

  return (
    <div className="wiki-category-banner" style={{ marginBottom: 24 }}>
      <Image
        src={banner.image}
        alt={banner.alt}
        unoptimized
        loading="eager"
        decoding="async"
        style={{ display: 'block', width: '100%', height: 'auto', borderRadius: 16 }}
      />
    </div>
  );
}

