import 'server-only';
import { cached } from './cache';
import { runDbRead, sql } from './db';
import { resolveSiteCategoryLinks, type SiteNavigationRow } from './siteNavigation';
import { serving } from './publicationConfig';
import { publishedValue } from './publicationReader';
import { readCatalog } from './publicationSources';

/** Home and every header share one small, invalidatable metadata read. */
export async function getSiteCategoryLinks() {
  try {
    if (serving('catalog')) {
      const catalog = await publishedValue('catalog', 0, readCatalog);
      const documents = new Set(catalog.documents.map(doc => String(doc.id)));
      const links: SiteNavigationRow[] = catalog.categories.map(row => ({
        category_id: row.id,
        document_id: row.document_id && documents.has(String(row.document_id)) ? row.document_id : null,
      }));
      if (documents.has('207')) links.push({ category_id: null, document_id: 207 });
      return resolveSiteCategoryLinks(links);
    }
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

