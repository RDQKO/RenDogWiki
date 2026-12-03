import { mediaUploadSizeError, videoFileType } from './mediaUploadLimits';

export type UploadedVideo = {
  id: number; name: string; url: string; folder_id: number; mime_type?: string | null;
};
const endpoint = '/api/image/upload/video';

async function request(body: Record<string, unknown>) {
  const response = await fetch(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `영상 업로드 실패 (${response.status})`);
  return data;
}

/** File bytes go straight to S3, outside the Vercel function request body. */
export async function uploadVideo(file: File, folderId: number): Promise<UploadedVideo[]> {
  const sizeError = mediaUploadSizeError(file);
  if (sizeError) throw new Error(sizeError);
  if (!videoFileType(file)) throw new Error('영상 파일을 선택해 주세요.');
  const upload = await request({ action: 'prepare', folderId, name: file.name, size: file.size, type: file.type });
  try {
    const form = new FormData();
    for (const [key, value] of Object.entries(upload.fields as Record<string, string>)) form.append(key, value);
    form.append('file', file); // S3 requires the file to be the last POST field.
    // A simple cross-origin POST works without changing the bucket's CORS policy.
    // Its opaque response is NOT proof of success: the server verifies S3 below.
    await fetch(upload.url, { method: 'POST', mode: 'no-cors', credentials: 'omit', body: form });
    let result;
    try {
      result = await request({ action: 'complete', token: upload.token });
    } catch {
      // Completion is idempotent, including a lost response after DB commit.
      result = await request({ action: 'complete', token: upload.token });
    }
    if (!Array.isArray(result.images) || !result.images.length) throw new Error('영상 업로드 결과를 확인할 수 없습니다.');
    return result.images;
  } catch (error) {
    // Only the temporary key can be removed; a committed asset is never deleted.
    await request({ action: 'cancel', token: upload.token }).catch(() => {});
    throw error;
  }
}
