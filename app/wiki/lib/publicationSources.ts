import 'server-only';
import { sql } from './db';
import { parseManifest } from './previewImageManifest';
import type { AdditionalImageStyle, ImageManifest } from './imageReplacements';

// One stable group per logical image. History, the current base and its styles always move together.
export async function readImagePart(part: number): Promise<ImageManifest> {
  const rows = await sql<{
    s3_key: string; url: string; history: string[] | null; styles: Partial<Record<AdditionalImageStyle, string>> | null;
  }[]>`
    SELECT i.s3_key,i.url,
      (SELECT json_agg(k ORDER BY k) FROM (
        SELECT s3_key AS k FROM image_versions WHERE image_id=i.id
        UNION SELECT s3_key FROM image_variants WHERE image_id=i.id
      ) h WHERE k<>i.s3_key) AS history,
      (SELECT json_object_agg(style,url ORDER BY style) FROM image_variants WHERE image_id=i.id) AS styles
    FROM images i
    WHERE i.id % 8 = ${part} AND (
      EXISTS (SELECT FROM image_versions WHERE image_id=i.id)
      OR EXISTS (SELECT FROM image_variants WHERE image_id=i.id)
    ) ORDER BY i.id`;
  const value: ImageManifest = { aliases: {}, variants: {} };
  for (const row of rows) {
    for (const key of row.history ?? []) value.aliases[key] = row.url;
    if (row.styles) value.variants[row.s3_key] = row.styles;
  }
  return parseManifest(value);
}

export type Catalog = {
  categories: { id: number; name: string; parent_id: number | null; order: number; document_id: string | number | null;
    icon: string | null; mode_tags: string[] | null }[];
  documents: { id: number; title: string; path: string; icon: string | null; is_featured: boolean;
    special: string | null; order: number; updated_at: string | null }[];
  featured: null;
};

// Match /api/bootstrap exactly. Both lists come from one statement snapshot. No uploader or content.
export async function readCatalog(): Promise<Catalog> {
  const [row] = await sql<Catalog[]>`
    SELECT COALESCE((SELECT json_agg(c ORDER BY c.parent_id,c."order") FROM (
      SELECT id,name,parent_id,"order",document_id,icon,mode_tags FROM categories
    ) c),'[]'::json) AS categories,
    COALESCE((SELECT json_agg(d ORDER BY d.id) FROM (
      SELECT id,title,path,icon,coalesce(is_featured,false) AS is_featured,
        special,coalesce("order",0) AS "order",updated_at FROM documents
    ) d),'[]'::json) AS documents`;
  return {
    categories: row.categories,
    documents: row.documents.map(doc => ({
      ...doc, updated_at: doc.updated_at ? new Date(doc.updated_at).toISOString() : null,
    })),
    featured: null,
  };
}
