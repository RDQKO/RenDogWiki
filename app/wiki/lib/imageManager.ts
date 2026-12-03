import { managedImageKey } from './imageReplacements';
export type ManagerFolder = { id: number; name: string; parent_id: number | null };

export function folderPath(id: number | null, byId: Map<number, ManagerFolder>): ManagerFolder[] {
  const path: ManagerFolder[] = [],
    visited = new Set<number>();
  let current = id === null ? undefined : byId.get(id);
  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    path.unshift(current);
    current = current.parent_id === null ? undefined : byId.get(current.parent_id);
  }
  return path;
}
export function filterFolderTree<T extends ManagerFolder>(
  folders: T[],
  query: string,
): { folders: T[]; open: Record<number, boolean> } {
  const q = query.trim().toLocaleLowerCase(),
    byId = new Map(folders.map((f) => [f.id, f]));
  if (!q) return { folders, open: {} };
  const included = new Set<number>(),
    open: Record<number, boolean> = {};
  for (const folder of folders) {
    const path = folderPath(folder.id, byId);
    if (
      path
        .map((p) => p.name)
        .join('/')
        .toLocaleLowerCase()
        .includes(q)
    ) {
      for (const parent of path) {
        included.add(parent.id);
        open[parent.id] = true;
      }
    }
  }
  return { folders: folders.filter((f) => included.has(f.id)), open };
}
export function isVideoMedia(media: {
  mime_type?: string | null;
  url?: string;
  name?: string;
}): boolean {
  return (
    (media.mime_type || '').toLowerCase().startsWith('video/') ||
    /\.(mp4|webm|mov)(?:[?#]|$)/i.test(media.url || '') ||
    /\.(mp4|webm|mov)(?:[?#]|$)/i.test(media.name || '')
  );
}

/** Inspect actual managed URLs, including JSON text and old escaped Slate data. */
export function referencesManagedImage(value: unknown, keys: Set<string>, depth = 0): boolean {
  if (depth > 40 || value == null) return false;
  if (Array.isArray(value)) return value.some((v) => referencesManagedImage(v, keys, depth + 1));
  if (typeof value === 'object')
    return Object.values(value).some((v) => referencesManagedImage(v, keys, depth + 1));
  if (typeof value !== 'string') return false;
  const key = managedImageKey(value);
  if (key && keys.has(key)) return true;
  if (/^[\s]*[\[{\"]/.test(value)) {
    try {
      const parsed = JSON.parse(value);
      if (parsed !== value && referencesManagedImage(parsed, keys, depth + 1)) return true;
    } catch {
      /* Plain text may contain a URL. */
    }
  }
  for (const candidate of value.match(/https?:\/\/[^\s"'<>\\]+/g) || []) {
    const candidateKey = managedImageKey(candidate);
    if (candidateKey && keys.has(candidateKey)) return true;
  }
  return false;
}
