export const REVISION_KINDS = {
  error: '내용 오류',
  outdated: '오래된 정보',
  missing: '내용 보완',
  media: '이미지·영상',
  other: '기타',
} as const;
export const REVISION_STATUSES = {
  pending: '접수',
  reviewing: '검토 중',
  resolved: '반영 완료',
  closed: '종료',
  cancelled: '취소',
} as const;
export type RevisionKind = keyof typeof REVISION_KINDS;
export type RevisionStatus = keyof typeof REVISION_STATUSES;
export type RevisionRequest = {
  id: number;
  document_id: number | null;
  document_title: string;
  document_path: string | null;
  kind: RevisionKind;
  section: string;
  description: string;
  suggestion: string;
  status: RevisionStatus;
  response: string;
  version: number;
  created_at: string;
  updated_at: string;
  requester_name: string | null;
  responder_name: string | null;
};
export function isRevisionKind(value: unknown): value is RevisionKind {
  return typeof value === 'string' && Object.hasOwn(REVISION_KINDS, value);
}
export function isRevisionStatus(value: unknown): value is RevisionStatus {
  return typeof value === 'string' && Object.hasOwn(REVISION_STATUSES, value);
}
export function canTransitionRevision(from: RevisionStatus, to: RevisionStatus): boolean {
  if (from === to) return true;
  if (from === 'cancelled') return false;
  if (from === 'pending' || from === 'reviewing')
    return ['pending', 'reviewing', 'resolved', 'closed'].includes(to);
  return to === 'reviewing';
}
