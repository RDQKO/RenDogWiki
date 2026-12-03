export const IMAGE_UPLOAD_LIMIT_BYTES = Math.floor(3.9 * 1024 * 1024);
export const VIDEO_UPLOAD_LIMIT_BYTES = 10 * 1024 * 1024;

const videoTypes: Record<string, string> = {
  avi: 'video/x-msvideo', m4v: 'video/mp4', mkv: 'video/x-matroska',
  mov: 'video/quicktime', mp4: 'video/mp4', mpeg: 'video/mpeg',
  mpg: 'video/mpeg', ogg: 'video/ogg', ogv: 'video/ogg', webm: 'video/webm',
};

export function videoFileType(file: { name: string; type: string }) {
  const extension = file.name.split('.').pop()?.toLowerCase() || '';
  const mime = file.type.toLowerCase();
  return mime.startsWith('video/') ? mime : Object.hasOwn(videoTypes, extension) ? videoTypes[extension] : null;
}

export function mediaUploadLimit(file: { name: string; type: string }) {
  return videoFileType(file) ? VIDEO_UPLOAD_LIMIT_BYTES : IMAGE_UPLOAD_LIMIT_BYTES;
}

export function mediaUploadSizeError(file: { name: string; type: string; size: number }) {
  if (file.size <= mediaUploadLimit(file)) return null;
  return `${file.name}: ${videoFileType(file) ? '영상은 10MB' : '이미지는 3.9MB'} 이하로 선택해 주세요.`;
}
