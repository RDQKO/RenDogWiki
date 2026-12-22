import { source } from '../../_lib/server';

// Read the wiki's existing price table, with short CDN/ISR caching.
export const dynamic = 'force-static';
export const revalidate = 300;
export async function GET() {
  try {
    return Response.json({ data: await source('price') });
  } catch {
    return Response.json({ data: {}, fallback: true });
  }
}
