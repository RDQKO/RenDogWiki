import type { SQL } from '@/wiki/lib/db';
/** Existing content uses Minecraft names as owner labels. Keep IDs, files and layout intact. */
export async function transferContentOwnership(
  db: Pick<SQL, 'unsafe'>,
  before: string,
  after: string,
) {
  if (!before.trim()) return;
  for (const table of [
    'images',
    'image_folders',
    'documents',
    'categories',
    'faq_questions',
    'npc',
    'village',
    'head_finder',
  ]) {
    await db.unsafe(`UPDATE "${table}" SET uploader=$1 WHERE lower(uploader)=lower($2)`, [
      after,
      before,
    ]);
  }
}
