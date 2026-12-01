import 'server-only';
import { unstable_cache } from 'next/cache';
import { sql } from '@/wiki/lib/db';
import { escapeLike } from '@/wiki/lib/apiInput';
import { managedImageHostnames } from '@/wiki/lib/imageReplacements';
export class ImageUsageError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Match complete managed object URLs, including escaped Slate JSON and URI-encoded keys. */
export function imageReferencePatterns(keys: string[]): string[] {
  const hosts = managedImageHostnames().map(escapeRegex).join('|');
  return Array.from(
    new Set(
      keys.flatMap((key) => {
        const encoded = key.split('/').map(encodeURIComponent).join('/');
        return [key, encoded].map(
          (path) =>
            `(^|["'[:space:]<>(])https?://(?:${hosts})/${escapeRegex(path).replace(/%([A-F0-9])([A-F0-9])/g, (_match, a: string, b: string) => '%' + (/[A-F]/.test(a) ? `[${a.toLowerCase()}${a}]` : a) + (/[A-F]/.test(b) ? `[${b.toLowerCase()}${b}]` : b))}` +
            String.raw`($|[?#"'[:space:]<>)]|\\)`,
        );
      }),
    ),
  );
}

export async function readImageUsagePage(id: number, limit: number, offset: number) {
  const current = await sql`SELECT name FROM images WHERE id=${id}`;
  if (!current.length) throw new ImageUsageError(404, '이미지를 찾을 수 없습니다.');
  const files =
    await sql`SELECT s3_key FROM images WHERE id=${id} UNION SELECT s3_key FROM image_versions WHERE image_id=${id} UNION SELECT s3_key FROM image_variants WHERE image_id=${id}`;
  const keys = Array.from(
    new Set<string>(
      files
        .map((file) => file.s3_key)
        .filter((key): key is string => typeof key === 'string' && key.startsWith('images/')),
    ),
  );
  const needles = Array.from(
    new Set(
      keys.flatMap((key) => {
        const name = key.split('/').pop()!;
        return [name, encodeURIComponent(name)];
      }),
    ),
  ).map((name) => '%' + escapeLike(name) + '%');
  const patterns = imageReferencePatterns(keys);
  let items: Record<string, string>[] = [],
    total = 0;
  if (patterns.length) {
    const rows = await sql`WITH refs AS (
      SELECT 'document' AS kind,d.id::text AS id,d.title AS name,('/wiki?id='||d.id)::text AS href,jsonb_build_array(d.icon,c.content)::text AS data FROM documents d LEFT JOIN document_contents c ON c.document_id=d.id
      UNION ALL SELECT 'category',id::text,name,'/manage/category',COALESCE(icon,'') FROM categories
      UNION ALL SELECT 'npc',id::text,name,'/manage/npc',jsonb_build_array(icon,pictures,rewards)::text FROM npc
      UNION ALL SELECT 'village',id::text,name,'/manage/npc',jsonb_build_array(icon,head_icon)::text FROM village
      UNION ALL SELECT 'head',id::text,('머리 찾기 #'||id),'/manage/head',pictures::text FROM head_finder
      UNION ALL SELECT 'faq',id::text,title,COALESCE((SELECT '/wiki?id='||d.id FROM documents d WHERE lower(d.special) LIKE 'faq%' OR d.special LIKE '자주%' OR d.special LIKE '질문%' ORDER BY d.id LIMIT 1),'/wiki'),COALESCE(content,'') FROM faq_questions
    ), matches AS MATERIALIZED (
      SELECT kind,id,name,href FROM refs WHERE data ILIKE ANY(${needles}) AND regexp_replace(data,${String.raw`\\+/`},'/','g') ~ ANY(${patterns})
    ) SELECT (SELECT count(*)::int FROM matches) AS total,COALESCE((SELECT jsonb_agg(page) FROM(SELECT kind,id,name,href FROM matches ORDER BY kind,name,id LIMIT ${limit} OFFSET ${offset}) page),'[]'::jsonb) AS items`;
    items = rows[0].items;
    total = Number(rows[0].total);
  }
  return {
    name: current[0].name,
    items,
    total,
    nextOffset: offset + items.length < total ? offset + items.length : null,
    checkedAt: new Date().toISOString(),
    cacheSeconds: 30,
    scope:
      '현재 문서·카테고리 아이콘·FAQ·NPC·마을·머리 찾기의 저장된 참조를 확인합니다. 과거 문서 이력과 외부 사이트는 제외됩니다.',
  };
}
export const cachedImageUsagePage = unstable_cache(
  readImageUsagePage,
  ['image-usage-metadata-v3'],
  { revalidate: 30 },
);
