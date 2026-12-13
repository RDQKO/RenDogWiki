import { randomBytes } from 'node:crypto';
import { publicationTarget, serving } from '@/wiki/lib/publicationConfig';

export const dynamic = 'force-dynamic';

// Verify the two real HTTP responses in the viewer's authenticated Preview tab.
// This route has no app layout, database access, credential input or external reporting.
export function GET() {
  const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' };
  if (process.env.VERCEL_ENV !== 'preview') return new Response(null, { status: 404, headers });
  if (publicationTarget()?.mode === 'publish') {
    return new Response('현재는 파일 생성만 검증 중입니다. 읽기 전환 후 검사하세요.', { status: 503, headers });
  }
  if (!serving('images') && !process.env.IMAGE_MANIFEST_PREVIEW_URL?.trim()) {
    return new Response('Preview에 IMAGE_MANIFEST_PREVIEW_URL 설정이 없습니다.', { status: 503, headers });
  }
  const nonce = randomBytes(16).toString('base64');
  return new Response(`<!doctype html>
<html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>렌독위키 이미지 연결 검사</title>
<h2 id="result">이미지 연결 확인 중…</h2><p id="info"></p>
<script nonce="${nonce}">
  const result = document.getElementById('result');
  const info = document.getElementById('info');
  const request = headers => fetch('/api/image/replacements', {
    headers, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000)
  });
  async function check() {
    const first = await request({});
    if (first.status !== 200) throw Error('첫 요청 HTTP ' + first.status);
    const source = '${serving('images') ? 'snapshot' : 'cloudfront'}';
    if (first.headers.get('x-wiki-image-source') !== source) throw Error('예상한 파일 경로를 사용하지 않았습니다.');
    const bytes = await first.arrayBuffer();
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const digest = Array.from(hash, b => b.toString(16).padStart(2, '0')).join('');
    const expected = location.hash.slice(1);
    const tag = first.headers.get('etag');
    if (!tag || tag.replace(/^W\\//, '') !== '"' + digest + '"') throw Error('응답과 ETag가 일치하지 않습니다.');
    if (expected && expected !== digest) throw Error('지정한 파일과 내용이 다릅니다.');
    const {aliases, variants} = JSON.parse(new TextDecoder().decode(bytes));
    const again = await request({'If-None-Match': tag});
    if (again.headers.get('x-wiki-image-source') !== source) throw Error('재요청에서 DB로 우회했습니다.');
    if (again.status !== 304 || (await again.arrayBuffer()).byteLength !== 0) {
      throw Error('재요청 HTTP ' + again.status + ' (304 필요)');
    }
    result.textContent = '이미지 연결 검사 통과';
    info.textContent = 'HTTP 200 → 304 · 이전 주소 ' + Object.keys(aliases).length +
      '개 · 스타일 ' + Object.keys(variants).length + '개 · ' + digest.slice(0, 12);
  }
  check().catch(error => {
    result.textContent = '이미지 연결 검사 실패';
    info.textContent = error.message;
  });
</script></html>`, {
    headers: {
      ...headers, 'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "default-src 'none'; script-src 'nonce-" + nonce + "'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
    },
  });
}
