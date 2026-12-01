import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/wiki/lib/db';
import { requireRole } from '@/wiki/lib/requireRole';
import { boundedInteger, escapeLike } from '@/wiki/lib/apiInput';
import { PRIVATE_HEADERS } from '@/wiki/lib/requestSecurity';
export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest) {
  const reply = (data: unknown, status = 200) =>
    NextResponse.json(data, { status, headers: PRIVATE_HEADERS });
  try {
    const auth = await requireRole(['writer', 'admin']);
    if (!auth.ok) return reply({ error: '이미지 관리 권한이 필요합니다.' }, auth.status);
    const p = req.nextUrl.searchParams,
      scope = p.get('scope') || 'folder',
      type = p.get('type') || 'all',
      assignment = p.get('assignment') || 'all',
      sort = p.get('sort') || 'newest';
    const folder = Number(p.get('folder') || 0),
      q = (p.get('q') || '').trim().slice(0, 200);
    if (
      !['folder', 'all'].includes(scope) ||
      !['all', 'image', 'video'].includes(type) ||
      !['all', 'vanilla', '3d', 'missing-vanilla', 'missing-3d'].includes(assignment) ||
      !['newest', 'name'].includes(sort) ||
      !Number.isSafeInteger(folder) ||
      folder < 0
    )
      return reply({ error: '검색 조건을 확인해주세요.' }, 400);
    const limit = boundedInteger(p.get('limit'), 60, 1, 100),
      offset = boundedInteger(p.get('offset'), 0, 0, 1000000);
    const video = sql`(COALESCE(i.mime_type,'') LIKE 'video/%' OR COALESCE(i.url,'') ~* '\\.(mp4|webm|mov)([?#]|$)')`;
    const where = sql`${scope === 'all' ? sql`TRUE` : folder === 0 ? sql`(i.folder_id IS NULL OR i.folder_id=0)` : sql`i.folder_id=${folder}`}
      AND ${q ? sql`i.name ILIKE ${'%' + escapeLike(q) + '%'}` : sql`TRUE`}
      AND ${type === 'all' ? sql`TRUE` : type === 'video' ? video : sql`NOT ${video}`}
      AND ${assignment === 'all' ? sql`TRUE` : sql`NOT ${video} AND ${assignment.startsWith('missing-') ? sql`NOT` : sql``} EXISTS(SELECT 1 FROM image_variants v WHERE v.image_id=i.id AND v.style=${assignment.replace('missing-', '')})`}`;
    const order = sort === 'name' ? sql`lower(i.name),i.id DESC` : sql`i.id DESC`;
    const items = await sql`SELECT i.id,i.name,i.url,i.folder_id,i.mime_type,i.uploader,
      ARRAY(SELECT style FROM image_variants v WHERE v.image_id=i.id ORDER BY style) AS variant_styles
      FROM images i WHERE ${where} ORDER BY ${order} LIMIT ${limit} OFFSET ${offset}`;
    const total = Number((await sql`SELECT count(*)::int AS n FROM images i WHERE ${where}`)[0].n);
    return reply({
      items,
      total,
      nextOffset: offset + items.length < total ? offset + items.length : null,
    });
  } catch (error) {
    console.error('[image:inventory]', error);
    return reply({ error: '미디어 목록을 불러오지 못했습니다. 다시 시도해주세요.' }, 503);
  }
}
