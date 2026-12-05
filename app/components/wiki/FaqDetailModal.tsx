'use client';

import Modal from '@/components/common/Modal';
import '@/wiki/css/faq-detail-modal.css';

export type FaqItem = {
  id: number;
  title: string;
  content: string;
  tags: string[];
  uploader: string;
  created_at?: string;
  updated_at?: string;
};

/** Canonical FAQ document template, shared by the page, search and floating panel. */
export function FaqDetailModal({ sel, onClose, loading = false, error = '', onRetry }: {
  sel: FaqItem;
  onClose: () => void;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
}) {
  return <Modal open onClose={onClose} ariaLabel={sel.title}
    overlayClassName="faq-modal-backdrop" surfaceClassName="faq-modal">
    <div className="faq-modal-header">
      <div className="faq-modal-title">
        <span className="faq-qa q" aria-hidden="true">Q</span>
        <h3 id={`faq-detail-title-${sel.id}`}>{sel.title}</h3>
      </div>
      <button type="button" className="faq-modal-close" onClick={onClose} aria-label="질문 상세 닫기">✕</button>
    </div>
    <div className="faq-modal-body" data-faq-detail={sel.id} aria-busy={loading}>
      <div className="qa-line a">
        <span className="faq-qa a" aria-hidden="true">A</span>
        {loading ? <p className="qa-text" role="status">답변을 불러오는 중입니다.</p>
          : error ? <div className="faq-modal-error" role="alert">
            <p className="qa-text">{error}</p>
            {onRetry && <button type="button" className="rd-btn" onClick={onRetry}>다시 시도</button>}
          </div>
            : <p className="qa-text">{sel.content}</p>}
      </div>
    </div>
  </Modal>;
}
