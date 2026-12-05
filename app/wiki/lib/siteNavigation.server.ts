import 'server-only';
import { cached } from './cache';
import { runDbRead, sql } from './db';
import { resolveSiteCategoryLinks, type SiteNavigationRow } from './siteNavigation';

/** Home and every header share one small, invalidatable metadata read. */
export async function getSiteCategoryLinks() {
  try {
    return await cached('site:category-navigation:v2', {
      ttlSec: 600,
      tags: ['category:list', 'category:tree', 'doc:list'],
    }, async () => {
      const rows = await runDbRead('site:category-navigation', async () => await sql`
        SELECT c.id AS category_id, d.id AS document_id
        FROM categories c
        LEFT JOIN documents d ON d.id::text = c.document_id::text
        WHERE c.id IN (32, 87, 34, 88, 89, 31, 27, 38)
        UNION ALL
        SELECT NULL AS category_id, d.id AS document_id FROM documents d WHERE d.id = 207
      `, 0);
      return resolveSiteCategoryLinks(rows as unknown as SiteNavigationRow[]);
    });
  } catch (error) {
    console.error('[site navigation] metadata unavailable:', error);
    return resolveSiteCategoryLinks([]);
  }
}

