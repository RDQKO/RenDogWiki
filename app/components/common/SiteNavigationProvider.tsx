'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { resolveSiteCategoryLinks, type SiteCategoryLink } from '@/wiki/lib/siteNavigation';

const NavigationContext = createContext<SiteCategoryLink[]>(resolveSiteCategoryLinks([]));

export function SiteNavigationProvider({ links, children }: { links: SiteCategoryLink[]; children: ReactNode }) {
  return <NavigationContext.Provider value={links}>{children}</NavigationContext.Provider>;
}

export function useSiteNavigation() {
  return useContext(NavigationContext);
}

