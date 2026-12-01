import { NextResponse } from 'next/server';
import { sql } from '@/wiki/lib/db';
import { requireRole } from '@/wiki/lib/requireRole';
import { escapeLike, isPositiveId } from '@/wiki/lib/apiInput';
import { referencesManagedImage } from '@/wiki/lib/imageManager';
import { PRIVATE_HEADERS } from '@/wiki/lib/requestSecurity';
export const dynamic = 'force-dynamic';
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const reply = (data: unknown, status = 200) =>
    NextResponse.json(data, { status, headers: PRIVATE_HEADERS });
  try {
    const auth = await requireRole(['writer', 'admin']);
    if (!auth.ok) return reply({ error: '이미지 관리 권한이 필요합니다.' }, auth.status);
    const id = Number((await ctx.params).id);
    if (!isPositiveId(id)) return reply({ error: '잘못된 이미지 번호입니다.' }, 400);
    const current = await sql`SELECT id,name FROM images WHERE id=${id}`;
    if (!current.length) return reply({ error: '이미지를 찾을 수 없습니다.' }, 404);
    const files =
      await sql`SELECT s3_key FROM images WHERE id=${id} UNION SELECT s3_key FROM image_versions WHERE image_id=${id} UNION SELECT s3_key FROM image_variants WHERE image_id=${id}`;
    const keys = new Set<string>(files.map((f) => String(f.s3_key)).filter(Boolean));
    const needles = Array.from(
      new Set(
        Array.from(keys).flatMap((key) => {
          const name = key.split('/').pop()!;
          return [name, encodeURIComponent(name)];
        }),
      ),
    ).map((name) => '%' + escapeLike(name) + '%');
    if (!needles.length) return reply({ items: [], name: current[0].name });
    const rows = await sql`
      WITH refs AS (
        SELECT 'document' AS kind,d.id::text AS id,d.title AS name,('/wiki?id='||d.id)::text AS href,
          jsonb_build_array(d.icon,c.content)::text AS data FROM documents d LEFT JOIN document_contents c ON c.document_id=d.id
        UNION ALL SELECT 'category',id::text,name,'/manage/category',COALESCE(icon,'') FROM categories
        UNION ALL SELECT 'npc',id::text,name,'/manage/npc',jsonb_build_array(icon,pictures,rewards)::text FROM npc
        UNION ALL SELECT 'village',id::text,name,'/manage/npc',jsonb_build_array(icon,head_icon)::text FROM village
        UNION ALL SELECT 'head',id::text,('머리 찾기 #'||id),'/manage/head',pictures::text FROM head_finder
        UNION ALL SELECT 'faq',id::text,title,COALESCE((SELECT '/wiki?id='||d.id FROM documents d WHERE lower(d.special) LIKE 'faq%' OR d.special LIKE '자주%' OR d.special LIKE '질문%' ORDER BY d.id LIMIT 1),'/wiki'),COALESCE(content,'') FROM faq_questions
      ) SELECT kind,id,name,href,data FROM refs WHERE data ILIKE ANY(${needles})
    `;
    const matches = rows.filter((row) => referencesManagedImage(row.data, keys));
    return reply({
      name: current[0].name,
      items: matches.map(({ kind, id, name, href }) => ({ kind, id, name, href })),
      scope:
        '현재 문서·카테고리 아이콘·FAQ·NPC·마을·머리 찾기 데이터. 이전 문서 이력과 외부 사이트는 제외됩니다.',
    });
  } catch (error) {
    console.error('[image:usage]', error);
    return reply({ error: '사용처를 확인하지 못했습니다. 다시 시도해주세요.' }, 503);
  }
}
