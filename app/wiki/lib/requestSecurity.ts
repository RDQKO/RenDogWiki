import { NextResponse } from 'next/server';

export const PRIVATE_HEADERS = { 'Cache-Control': 'no-store, private', Vary: 'Cookie' };
export function jsonOriginError(req: Request): NextResponse | null {
  const origin = req.headers.get('origin');
  if (
    (origin && origin !== new URL(req.url).origin) ||
    req.headers.get('sec-fetch-site') === 'cross-site'
  ) {
    return NextResponse.json(
      { error: '이 사이트에서 다시 요청해주세요.' },
      { status: 403, headers: PRIVATE_HEADERS },
    );
  }
  if (!req.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    return NextResponse.json(
      { error: 'JSON 요청이 필요합니다.' },
      { status: 415, headers: PRIVATE_HEADERS },
    );
  }
  return null;
}
