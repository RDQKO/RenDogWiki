'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import WikiHeader from '@/components/common/Header';
import SearchBox from '@/components/common/SearchBox';
import CategoryIcon from '@/components/common/CategoryIcon';
import { useAuth } from '@/components/auth/AuthProvider';
import { useSiteNavigation } from '@/components/common/SiteNavigationProvider';
import NpcDetailModal, { type Npc } from '@/components/wiki/NpcDetailModal';
import { normalizeNpcPayload } from './homeNpcDetails';
import { categoryImages, sceneryImages } from './homeImages';
import HomeAtmosphere from './HomeAtmosphere';
import '@/wiki/css/readerTheme.css';
import styles from './home.module.css';

const scenery = Object.fromEntries(Object.entries(sceneryImages).map(([key, image]) => [
  '--home-' + key, `url("${image.src}")`,
])) as CSSProperties;

function Leaf({ mirrored = false }: { mirrored?: boolean }) {
  return <svg viewBox="0 0 40 40" aria-hidden="true" className={mirrored ? styles.mirroredLeaf : ''}>
    <path d="M33 33C22 29 14 20 8 8" fill="none" stroke="#96b95d" strokeWidth="2" strokeLinecap="round" />
    <path d="M14 19C3 20 1 11 2 7c9 0 15 4 12 12ZM18 24c-3-10 2-16 7-17 5 8 1 16-7 17Zm7 6c-9 4-14 0-16-5 8-5 14-4 16 5Zm3 1c-1-9 3-13 9-14 2 7-1 13-9 14Z" fill="#a8c568" />
  </svg>;
}

function SearchAccent({ mirrored = false }: { mirrored?: boolean }) {
  return <svg viewBox="0 0 32 24" aria-hidden="true" className={mirrored ? styles.mirroredAccent : ''}>
    <path d="m5 13 9 4M18 3l5 9" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
  </svg>;
}

export default function HomePage() {
  const { user } = useAuth();
  const categories = useSiteNavigation();
  const [npc, setNpc] = useState<Npc | null>(null);
  const [npcLoading, setNpcLoading] = useState(false);
  const [npcError, setNpcError] = useState('');
  const npcRequest = useRef<AbortController | null>(null);
  useEffect(() => () => npcRequest.current?.abort(), []);

  const openNpc = useCallback(async (id: number) => {
    npcRequest.current?.abort();
    const controller = new AbortController(); npcRequest.current = controller;
    setNpcLoading(true); setNpcError('');
    try {
      const response = await fetch('/api/npcs/' + encodeURIComponent(id), { cache: 'no-store', signal: controller.signal });
      if (!response.ok) throw new Error('NPC 조회 실패');
      const nextNpc = normalizeNpcPayload(await response.json());
      if (!Number.isSafeInteger(nextNpc.id) || nextNpc.id <= 0) throw new Error('잘못된 NPC 정보');
      if (!controller.signal.aborted) setNpc(nextNpc);
    } catch { if (!controller.signal.aborted) setNpcError('NPC 정보를 불러오지 못했습니다. 다시 검색해 주세요.'); }
    finally { if (!controller.signal.aborted) setNpcLoading(false); }
  }, []);

  return <div className={`rd-home ${styles.page}`} style={scenery}>
    <WikiHeader user={user} onQuestNpcClick={openNpc} />
    <HomeAtmosphere />
    <aside className={`${styles.rail} ${styles.leftRail}`} aria-hidden="true" data-home-rail="left" />
    <aside className={`${styles.rail} ${styles.rightRail}`} aria-hidden="true" data-home-rail="right" />
    <main className={styles.main}>
      <section className={styles.hero} aria-label="위키 검색" data-home-hero="true">
        <p className={styles.eyebrow}>마인크래프트 렌독 서버 비공식 위키</p>
        <h1 className={styles.heroTitle}><Leaf />RDWIKI<Leaf mirrored /></h1>
        <h2 className={styles.heroQuestion}><SearchAccent /><span>무엇이 궁금하세요?</span><SearchAccent mirrored /></h2>
        <div className={styles.heroSearch}>
          <SearchBox width="100%" align="center" paddingLeft={0} placeholder="문서나 아이템 이름을 검색해 보세요"
            onQuestNpcClick={openNpc} resultModalOpen={Boolean(npc || npcLoading)} />
        </div>
      </section>
      <section className={styles.categories} aria-labelledby="home-categories-title">
        <div className={styles.sectionHeading}>
          <h2 id="home-categories-title"><svg viewBox="0 0 20 20" width="19" height="19" aria-hidden="true"><path fill="currentColor" d="M1 1h7v7H1Zm11 0h7v7h-7ZM1 12h7v7H1Zm11 0h7v7h-7Z" /></svg>카테고리 바로가기</h2>
          <Link href="/wiki?id=355" prefetch={false} className={styles.allDocuments}>전체 문서 보기 <span aria-hidden="true">›</span></Link>
        </div>
        <div className={styles.categoryGrid}>
          {categories.map((category, index) => <Link key={category.key} href={category.href} prefetch={false}
            className={`${styles.categoryCard} ${category.key === 'guide' ? styles.guideCard : ''}`}
            style={{ '--home-card-index': index } as CSSProperties}
            data-home-card="category" data-category-key={category.key} aria-disabled={!category.documentId || undefined}
            tabIndex={category.documentId ? undefined : -1} onClick={event => { if (!category.documentId) event.preventDefault(); }}>
            <div className={styles.cardArt} aria-hidden="true">
              <Image src={categoryImages[category.key]} alt="" fill unoptimized loading={index < 4 ? 'eager' : 'lazy'}
                sizes={category.key === 'guide' ? '(max-width: 760px) 50vw, 400px' : '(max-width: 760px) 50vw, 250px'} />
            </div>
            <div className={styles.cardText}>
              <div className={styles.cardHeadline}>
                <CategoryIcon kind={category.key} size={51} />
                <div className={styles.cardCopy}>
                  {category.key === 'guide' && <span className={styles.cardBadge}>처음이라면 여기부터!</span>}
                  <h3>{category.title}</h3><p>{category.description}</p>
                </div>
              </div>
            </div>
          </Link>)}
        </div>
      </section>
      <footer
              className={
                styles.footer
              }
              data-home-panel="footer"
            >
              <div
                className={
                  styles.footerBrand
                }
              >
                <Link
                  href="/"
                  aria-label="RDWIKI 홈"
                >
                  <Image
                    src="/images/home/branding/rdwiki-logo.png"
                    alt="RDWIKI"
                    width={360}
                    height={120}
                    className={
                      styles.footerLogo
                    }
                  />
                </Link>

                <span>
                  렌독 유저를 위한 비공식 정보 위키
                </span>
              </div>

              <div
                className={
                  styles.communityLinks
                }
                aria-label="렌독 커뮤니티"
              >
                <a
                  href="https://discord.gg/rendogkr"
                  target="_blank"
                  rel="noreferrer"
                  className={`${styles.communityLink} ${styles.communityLinkDiscord}`}
                  aria-label="렌독서버 디스코드 열기"
                  data-tooltip="렌독서버 디스코드"
                >
                  <svg
                    viewBox="0 0 16 16"
                    aria-hidden="true"
                  >
                    <path d="M13.545 2.907a13.2 13.2 0 0 0-3.257-.639c.05.09.11.212.15.315a12.3 12.3 0 0 0-3.495 0 8 8 0 0 1 .152-.315 13.2 13.2 0 0 0-3.258.639C1.735 6.028 1.06 9.067 1.36 12.06c1.253.93 2.466 1.494 3.659 1.865q.444-.608.808-1.272a8 8 0 0 1-1.262-.61q.158-.118.311-.242c2.434 1.126 5.073 1.126 7.477 0q.153.124.311.242a8 8 0 0 1-1.262.61q.364.665.808 1.272c1.193-.371 2.406-.935 3.659-1.865.35-3.467-.599-6.476-2.324-9.153M6.07 10.245c-.732 0-1.333-.667-1.333-1.485s.588-1.485 1.333-1.485c.752 0 1.345.673 1.333 1.485 0 .818-.588 1.485-1.333 1.485m4.639 0c-.733 0-1.334-.667-1.334-1.485s.588-1.485 1.334-1.485c.752 0 1.345.673 1.333 1.485 0 .818-.581 1.485-1.333 1.485" />
                  </svg>
                </a>

                <a
                  href="https://cafe.naver.com/rendogserver"
                  target="_blank"
                  rel="noreferrer"
                  className={`${styles.communityLink} ${styles.communityLinkNaver}`}
                  aria-label="렌독서버 공식카페 열기"
                  data-tooltip="렌독서버 공식카페"
                >
                  <span
                    aria-hidden="true"
                  >
                    N
                  </span>
                </a>

                <a
                  href="https://minelist.kr/servers/2113-rendog.kr"
                  target="_blank"
                  rel="noreferrer"
                  className={`${styles.communityLink} ${styles.communityLinkMinelist}`}
                  aria-label="마인리스트 열기"
                  data-tooltip="마인리스트"
                >
                  <svg
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path d="M6 5.5h12v3H6v-3Zm0 5h12v3H6v-3Zm0 5h8v3H6v-3Zm10 0h2v3h-2v-3Z" />
                  </svg>
                </a>
              </div>
            </footer>
    </main>
    {npcLoading && <div role="status" className={styles.notice}>NPC 정보를 불러오는 중입니다.</div>}
    {npcError && <div role="alert" className={styles.notice}>{npcError}<button type="button" onClick={() => setNpcError('')} aria-label="알림 닫기">×</button></div>}
    {npc && <NpcDetailModal npc={npc} onClose={() => setNpc(null)} />}
  </div>;
}
