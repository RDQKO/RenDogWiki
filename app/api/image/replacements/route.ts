import { NextRequest, NextResponse } from 'next/server';
import { getCachedImageManifest } from '@/wiki/lib/imageReplacementStore';
import { getPreviewImageManifest } from '@/wiki/lib/previewImageManifest';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const published = await getPreviewImageManifest();
    if (published) {
      const headers = { 'Cache-Control': 'no-store', ETag: published.etag };
      const tags = request.headers.get('if-none-match')?.split(',');
      if (tags?.some(tag => tag.trim() === '*' || tag.trim().replace(/^W\//, '') === published.etag)) {
        return new NextResponse(null, { status: 304, headers });
      }
      return NextResponse.json(published.manifest, { headers });
    }
    // One small manifest per visit/focus, never one request per displayed image.
    return NextResponse.json(await getCachedImageManifest(), { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[image/replacements]', error);
    return NextResponse.json({ error: '이미지 변경 정보를 불러오지 못했습니다.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
