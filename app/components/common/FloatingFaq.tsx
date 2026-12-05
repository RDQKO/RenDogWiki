'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ModalCard } from './Modal';
import { recordFaqView } from '@/wiki/lib/faqView';
import styles from './floatingFaq.module.css';

type Question = { id: number; title: string; tags: string[] };
type Answer = { id: number; content: string };
let summaryCache: { expires: number; items: Question[] } | null = null;
let summaryPending: Promise<Question[]> | null = null;
const answerCache = new Map<number, { expires: number; answer: Answer }>();

async function getQuestions() {
  if (summaryCache && summaryCache.expires > Date.now()) return summaryCache.items;
  if (summaryPending) return summaryPending;
  summaryPending = fetch('/api/faq?summary=1').then(async response => {
    if (!response.ok) throw new Error('FAQ 목록 조회 실패');
    const payload = await response.json();
    if (!Array.isArray(payload.items)) throw new Error('올바르지 않은 FAQ 목록');
    const items: Question[] = payload.items.map((q: Question) => ({
      id: Number(q.id), title: String(q.title), tags: Array.isArray(q.tags) ? q.tags.map(String) : [],
    })).filter((q: Question) => Number.isSafeInteger(q.id) && q.id > 0);
    summaryCache = { expires: Date.now() + 60_000, items };
    return items;
  }).finally(() => { summaryPending = null; });
  return summaryPending;
}

function Chevron({ open = false }: { open?: boolean }) {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    style={{ transform: open ? 'rotate(180deg)' : undefined }} aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>;
}
function QuestionMark() {
  return <svg width="23" height="23" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="currentColor" /><path d="M9.5 8.8a2.6 2.6 0 1 1 4.3 1.9c-1.2.9-1.8 1.1-1.8 2.8m0 3.2v.2" stroke="var(--faq-mark-color, white)" strokeWidth="2" strokeLinecap="round" /></svg>;
}

export default function FloatingFaq() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<Question[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [selected, setSelected] = useState<Question | null>(null);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [answerLoading, setAnswerLoading] = useState<number | null>(null);
  const [answerError, setAnswerError] = useState<number | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const answerController = useRef<AbortController | null>(null);
  const detailOpenRef = useRef(false);
  detailOpenRef.current = selected !== null;
  const visible = pathname === '/' || pathname === '/wiki';

  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => () => answerController.current?.abort(), []);
  useEffect(() => {
    if (!open || !visible) { answerController.current?.abort(); setSelected(null); setAnswerLoading(null); return; }
    let active = true;
    setLoading(true); setError('');
    void getQuestions().then(rows => { if (active) setItems(rows); })
      .catch(() => { if (active) setError('질문 목록을 불러오지 못했습니다.'); })
      .finally(() => { if (active) setLoading(false); });
    inputRef.current?.focus();
    const outside = (event: PointerEvent) => {
      if (!detailOpenRef.current && !rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !detailOpenRef.current) { setOpen(false); toggleRef.current?.focus(); }
    };
    document.addEventListener('pointerdown', outside); window.addEventListener('keydown', escape);
    return () => { active = false; document.removeEventListener('pointerdown', outside); window.removeEventListener('keydown', escape); };
  }, [open, visible, retry]);

  if (!visible) return null;
  const compact = (value: string) => value.toLowerCase().replace(/\s+/g, '');
  const term = compact(query.trim());
  const matches = term ? items.filter(q => compact(q.title + ' ' + q.tags.join(' ')).includes(term)) : items;
  const shown = matches.slice(0, term ? 12 : 6);

  function closeAnswer() {
    answerController.current?.abort(); setSelected(null); setAnswerLoading(null); setAnswerError(null);
  }

  async function openQuestion(question: Question) {
    setSelected(question); setAnswerError(null);
    answerController.current?.abort();
    const cached = answerCache.get(question.id);
    if (cached && cached.expires > Date.now()) {
      setAnswers(values => ({ ...values, [question.id]: cached.answer.content })); setAnswerLoading(null); return;
    }
    const controller = new AbortController(); answerController.current = controller; setAnswerLoading(question.id);
    try {
      const response = await fetch('/api/faq/' + question.id, { signal: controller.signal });
      if (!response.ok) throw new Error('답변 조회 실패');
      const answer: Answer = await response.json();
      if (controller.signal.aborted) return;
      const content = String(answer.content ?? '');
      answerCache.set(question.id, { expires: Date.now() + 60_000, answer: { id: question.id, content } });
      if (answerCache.size > 30) answerCache.delete(answerCache.keys().next().value!);
      setAnswers(values => ({ ...values, [question.id]: content }));
      void recordFaqView(question.id, pathname === '/' ? 'home' : 'list');
    } catch { if (!controller.signal.aborted) setAnswerError(question.id); }
    finally { if (!controller.signal.aborted) setAnswerLoading(null); }
  }

  return <>
    <div ref={rootRef} className={styles.root}>
      {open && <section id="floating-faq-panel" className={styles.panel} role="dialog" aria-modal="false" aria-labelledby="floating-faq-title">
        <div className={styles.heading}>
          <QuestionMark /><h2 id="floating-faq-title">자주 묻는 질문</h2>
          <button className={styles.close} type="button" aria-label="자주 묻는 질문 닫기"
            onClick={() => { setOpen(false); toggleRef.current?.focus(); }}>×</button>
        </div>
        <label className={styles.search}><span className={styles.visuallyHidden}>질문 검색</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></svg>
          <input ref={inputRef} value={query} onChange={event => setQuery(event.target.value)} placeholder="궁금한 질문을 검색해 보세요" />
          {query && <button type="button" aria-label="질문 검색어 지우기" onClick={() => { setQuery(''); inputRef.current?.focus(); }}>×</button>}
        </label>
        <div className={styles.list} aria-busy={loading}>
          {loading && <p role="status" className={styles.message}>질문을 불러오는 중입니다.</p>}
          {error && <div role="alert" className={styles.message}>{error}<button type="button" onClick={() => setRetry(value => value + 1)}>다시 시도</button></div>}
          {!loading && !error && shown.length === 0 && <p className={styles.message}>검색 결과가 없습니다.<br />다른 단어로 검색해 보세요.</p>}
          {!loading && !error && <ul>{shown.map(question => <li key={question.id}>
            <button type="button" className={styles.question} aria-haspopup="dialog"
              data-faq-question={question.id} onClick={() => void openQuestion(question)}>
              <span>{question.title}</span><span className={styles.questionArrow}><Chevron /></span>
            </button>
          </li>)}</ul>}
        </div>
        <footer className={styles.footer}><span>{items.length > 0 ? (term ? matches.length + '개 검색됨' : items.length + '개의 질문') : 'FAQ'}</span>
          <Link href="/wiki?id=71" prefetch={false} onClick={() => setOpen(false)}>상세 보기 <span aria-hidden="true">→</span></Link>
        </footer>
      </section>}
      <button ref={toggleRef} type="button" className={styles.toggle} onClick={() => setOpen(value => !value)}
        aria-expanded={open} aria-controls="floating-faq-panel"><QuestionMark /><span>자주 묻는 질문</span><Chevron open={open} /></button>
    </div>
    <ModalCard open={Boolean(selected)} onClose={closeAnswer} title={selected?.title ?? '자주 묻는 질문'} width={660}>
      {selected && <div className={styles.detail} data-faq-detail={selected.id}>
        <span className={styles.answerLabel}>답변</span>
        {answerLoading === selected.id ? <p role="status">답변을 불러오는 중입니다.</p>
          : answerError === selected.id ? <div role="alert"><p>답변을 불러오지 못했습니다.</p><button type="button" className="rd-btn" onClick={() => void openQuestion(selected)}>다시 시도</button></div>
            : <p className={styles.answerText}>{answers[selected.id]}</p>}
        {selected.tags.length > 0 && <div className={styles.tags}>{selected.tags.map(tag => <span key={tag}>#{tag}</span>)}</div>}
      </div>}
    </ModalCard>
  </>;
}
