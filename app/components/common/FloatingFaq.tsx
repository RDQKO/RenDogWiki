'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { FaqDetailModal } from '@/components/wiki/FaqDetailModal';
import { recordFaqView } from '@/wiki/lib/faqView';
import type { SiteCategoryKey } from '@/wiki/lib/siteNavigation';
import CategoryIcon from './CategoryIcon';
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

function shuffleQuestions(questions: Question[]) {
  const shuffled = [...questions];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

// FAQ summaries have no category field. Use the existing artwork as a decorative hint only.
function questionIcon({ title, tags }: Question): SiteCategoryKey {
  const text = [title, ...tags].join(' ');
  if (/도감|룬|머리|히든/.test(text)) return 'collection';
  if (/시세|캐시|후원|RP/i.test(text)) return 'prices';
  if (/거래|상점|구매|사나요/.test(text)) return 'trading';
  if (/강화|초월|무기|갑옷|막대기|전직|칠흑/.test(text)) return 'growth';
  if (/퀘스트|길라잡이/.test(text)) return 'quests';
  if (/보스|거미|골렘|관조자|수호자|벌레|던전|레이드|도장/.test(text)) return 'content';
  if (/아이템|정수|광물|의 알|몬스터 알/.test(text)) return 'items';
  if (/서버|버그|접속|규칙/.test(text)) return 'server';
  return 'guide';
}

function Chevron() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>;
}

function QuestionBubble() {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M8.5 19 4 22v-5a4 4 0 0 1-2-3.5V7a4.5 4.5 0 0 1 4.5-4.5h11A4.5 4.5 0 0 1 22 7v7a5 5 0 0 1-5 5Z" fill="currentColor" />
    <path d="M9.6 8.2a2.5 2.5 0 1 1 4 2C12.8 10.8 12 11 12 12.2M12 14.8v.05" stroke="#214934" strokeWidth="2" />
  </svg>;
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
    void getQuestions().then(rows => { if (active) setItems(shuffleQuestions(rows)); })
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
          <h2 id="floating-faq-title">자주 묻는 질문</h2>
          <button className={styles.close} type="button" aria-label="자주 묻는 질문 닫기"
            onClick={() => { setOpen(false); toggleRef.current?.focus(); }}>×</button>
        </div>
        <label className={styles.search}><span className={styles.visuallyHidden}>질문 검색</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></svg>
          <input ref={inputRef} value={query} onChange={event => setQuery(event.target.value)} placeholder="질문이나 태그로 검색" />
          {query && <button type="button" aria-label="질문 검색어 지우기" onClick={() => { setQuery(''); inputRef.current?.focus(); }}>×</button>}
        </label>
        <div className={styles.list} aria-busy={loading}>
          {loading && <p role="status" className={styles.message}>질문을 불러오는 중입니다.</p>}
          {error && <div role="alert" className={styles.message}>{error}<button type="button" onClick={() => setRetry(value => value + 1)}>다시 시도</button></div>}
          {!loading && !error && shown.length === 0 && <p className={styles.message}>검색 결과가 없습니다.<br />다른 단어로 검색해 보세요.</p>}
          {!loading && !error && <ul aria-label={term ? '검색 결과' : '무작위 질문'}>{shown.map(question => <li key={question.id}>
            <button type="button" className={styles.question} aria-haspopup="dialog"
              data-faq-question={question.id} onClick={() => void openQuestion(question)}>
              <CategoryIcon kind={questionIcon(question)} size={23} />
              <span>{question.title}</span>
              <Chevron />
            </button>
          </li>)}</ul>}
        </div>
        <footer className={styles.footer}><span aria-live="polite">{items.length > 0 ? (term ? matches.length + '개 검색됨' : items.length + '개의 질문') : 'FAQ'}</span>
          <Link href="/wiki?id=71" prefetch={false} onClick={() => setOpen(false)}>전체 질문 보기 <Chevron /></Link>
        </footer>
      </section>}
      <button ref={toggleRef} type="button" className={styles.toggle} onClick={() => { if (!open) setQuery(''); setOpen(value => !value); }}
        aria-label="자주 묻는 질문" aria-expanded={open} aria-controls="floating-faq-panel">
        <QuestionBubble />
        <span>자주 묻는 질문</span>
        <span className={styles.toggleChevron}><Chevron /></span>
      </button>
    </div>
    {selected && <FaqDetailModal
      sel={{ ...selected, content: answers[selected.id] ?? '', uploader: '' }}
      onClose={closeAnswer} loading={answerLoading === selected.id}
      error={answerError === selected.id ? '답변을 불러오지 못했습니다.' : ''}
      onRetry={() => void openQuestion(selected)} />}

  </>;
}
