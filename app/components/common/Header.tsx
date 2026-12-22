'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBars, faMagnifyingGlass, faXmark } from '@fortawesome/free-solid-svg-icons';
import HamburgerMenu from './HamburgerMenu';
import SearchBox from './SearchBox';
import ThemeToggle from './ThemeToggle';
import ImageStyleSelector from './ImageStyleSelector';
import CategoryIcon from './CategoryIcon';
import { useSiteNavigation } from './SiteNavigationProvider';
import { HEADER_CATEGORY_KEYS } from '@/wiki/lib/siteNavigation';
import '@/wiki/css/header.css';
import '@/wiki/css/categoryTree.css';
import '@/wiki/css/tableOfContentsHome.css';
import styles from '@/wiki/css/wikiHeaderHome.module.css';

type WikiHeaderProps = {
  user: { id: number; username: string; minecraft_name: string; email: string } | null;
  onQuestNpcClick?: (id: number) => void;
  mobileCategoryOpen?: boolean;
  onToggleMobileCategory?: () => void;
  hideAdminMenu?: boolean;
  currentDocumentId?: number | null;
};

export default function WikiHeader({
  user, onQuestNpcClick, mobileCategoryOpen = false, onToggleMobileCategory,
  hideAdminMenu = false, currentDocumentId,
}: WikiHeaderProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const discoveryRef = useRef<HTMLDivElement>(null);
  const searchButtonRef = useRef<HTMLButtonElement>(null);
  const links = useSiteNavigation();
  const navigation = links.filter(link => HEADER_CATEGORY_KEYS.includes(link.key));

  const closeSearch = (restoreFocus = false) => {
    setSearchOpen(false);
    if (restoreFocus) requestAnimationFrame(() => searchButtonRef.current?.focus());
  };

  useEffect(() => {
    if (!searchOpen) return;
    discoveryRef.current?.querySelector<HTMLInputElement>('input')?.focus();
    const outside = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (target?.closest?.('[role="dialog"]')) return;
      if (target && !discoveryRef.current?.contains(target)) setSearchOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('[aria-modal="true"]')) {
        setSearchOpen(false);
        requestAnimationFrame(() => searchButtonRef.current?.focus());
      }
    };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); window.removeEventListener('keydown', escape); };
  }, [searchOpen]);

  useEffect(() => {
    if (!isMenuOpen) return;
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setIsMenuOpen(false); };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [isMenuOpen]);

  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 768px)');
    const closeMobileAdminMenu = () => { if (mobile.matches) setIsMenuOpen(false); };
    mobile.addEventListener('change', closeMobileAdminMenu);
    return () => mobile.removeEventListener('change', closeMobileAdminMenu);
  }, []);

  async function handleLogout() {
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) { window.alert('로그아웃에 실패했습니다.'); return; }
      window.location.href = '/';
    } catch { window.alert('로그아웃 요청 중 오류가 발생했습니다.'); }
  }

  return <>
    <header className={`${styles.header} wiki-site-header`}>
      <div className={styles.inner}>
        <Link href="/" prefetch={false} className={styles.brand} aria-label="RDWIKI 홈">
          <Image src="/images/home/branding/rdwiki-logo.png" alt="RDWIKI" width={360} height={120} className={styles.brandLogo} priority />
        </Link>
        <div className={styles.discovery} ref={discoveryRef}>
          {searchOpen ? <div id="wiki-header-search" className={styles.search}>
            <div className={styles.searchField}>
              <SearchBox width="100%" paddingLeft={0} placeholder="문서나 아이템을 검색해 보세요"
                onQuestNpcClick={onQuestNpcClick ? id => { closeSearch(); onQuestNpcClick(id); } : undefined} />
            </div>
            <button type="button" className={styles.iconButton} onClick={() => closeSearch(true)} aria-label="검색 닫기" aria-expanded="true">
              <FontAwesomeIcon icon={faXmark} />
            </button>
          </div> : <>
            <nav className={styles.navigation} aria-label="대표 문서 탐색">
              {navigation.map(link => link.documentId ? <Link
                key={link.key} href={link.href} prefetch={false}
                className={styles.navLink} aria-current={currentDocumentId === link.documentId ? 'page' : undefined}>
                <CategoryIcon kind={link.key} size={25} /><span>{link.title}</span>
              </Link> : <span key={link.key} className={`${styles.navLink} ${styles.unavailable}`} aria-disabled="true">
                <CategoryIcon kind={link.key} size={25} /><span>{link.title}</span>
              </span>)}
              <a href="/calc" target="_blank" rel="noopener noreferrer" className={styles.navLink}
                aria-label="계산기 (새 탭에서 열기)" title="RDCalc · 새 탭에서 열기">
                <svg data-category-icon="calculator" width="25" height="25" viewBox="0 0 24 28" aria-hidden="true">
                  <path fill="#286840" d="M3 0h18v2h2v24h-2v2H3v-2H1V2h2z" />
                  <path fill="#5ab36a" d="M3 2h18v22H3z" />
                  <path fill="#e9f7c0" d="M5 4h14v6H5z" />
                  <path fill="#fff" d="M5 13h3v3H5zm5 0h3v3h-3zm-5 5h3v3H5zm5 0h3v3h-3z" />
                  <path fill="#ffe691" d="M15 13h4v8h-4z" />
                </svg>
                <span className={styles.externalLabel}>계산기
                  <svg className={styles.externalIcon} width="13" height="13" viewBox="0 0 16 16"
                    fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                    <path d="M9 2h5v5M14 2 7 9M7 3H2v11h11V9" />
                  </svg>
                </span>
              </a>
            </nav>
            <button ref={searchButtonRef} type="button" className={`${styles.iconButton} ${styles.searchButton}`}
              onClick={() => setSearchOpen(true)} aria-label="검색 열기" aria-expanded="false">
              <FontAwesomeIcon icon={faMagnifyingGlass} />
            </button>
          </>}
        </div>
        <div className={styles.actions}>
          <ImageStyleSelector /><ThemeToggle />
          {onToggleMobileCategory && <button type="button" className={`${styles.iconButton} ${styles.mobileMenuButton}`}
            onClick={onToggleMobileCategory} aria-label={mobileCategoryOpen ? '카테고리 닫기' : '카테고리 열기'}
            aria-controls="wiki-category-drawer" aria-expanded={mobileCategoryOpen} aria-haspopup="dialog">
            <FontAwesomeIcon icon={faBars} />
          </button>}
          {!hideAdminMenu && <button type="button" className={`${styles.iconButton} ${styles.adminMenuButton}`} onClick={() => setIsMenuOpen(true)}
            aria-label="메뉴 열기" aria-haspopup="dialog" aria-expanded={isMenuOpen}>
            <FontAwesomeIcon icon={faBars} />
          </button>}
        </div>
      </div>
    </header>
    {isMenuOpen && !hideAdminMenu && <HamburgerMenu isOpen onClose={() => setIsMenuOpen(false)}
      isLoggedIn={Boolean(user)} username={user?.minecraft_name || ''} uuid={undefined} onLogout={handleLogout} />}
  </>;
}
