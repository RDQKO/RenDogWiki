'use client';
import { useId, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth/AuthProvider';
import WikiHeader from '@/components/common/Header';
import ManagedImage from '@/components/common/ManagedImage';
import { ModalCard } from '@/components/common/Modal';
import RevisionRequestsPanel from '@/components/wiki/RevisionRequestsPanel';
import { formatWikiDate } from '@/wiki/lib/wikiDate';
import styles from './account.module.css';

type Setting = 'minecraft' | 'password' | 'sessions';
export default function MyPage() {
  const auth = useAuth(),
    router = useRouter();
  const [setting, setSetting] = useState<Setting | null>(null),
    [notice, setNotice] = useState(''),
    [loggingOut, setLoggingOut] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const user = auth.user;
  const logout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      const r = await fetch('/api/auth/logout', { method: 'POST' });
      if (!r.ok) throw new Error();
      auth.clearAuth();
      router.push('/login');
    } catch {
      setNotice('로그아웃하지 못했습니다. 다시 시도해주세요.');
    } finally {
      setLoggingOut(false);
    }
  };
  return (
    <div className={styles.root}>
      <WikiHeader user={user} />
      <main className={styles.main}>
        <div className={styles.heading}>
          <div>
            <span>MY RDWIKI</span>
            <h1>마이페이지</h1>
            <p>내 계정과 문서 수정 요청을 한곳에서 관리하세요.</p>
          </div>
          <Link href="/wiki" prefetch={false}>
            위키로 돌아가기 ↗
          </Link>
        </div>
        {auth.loading || !auth.hydrated ? (
          <p role="status">계정 정보를 불러오고 있습니다…</p>
        ) : !auth.loggedIn ? (
          <section className={styles.card}>
            <h2>{auth.degraded ? '계정 정보를 확인하지 못했습니다.' : '로그인이 필요합니다.'}</h2>
            <p>
              {auth.degraded
                ? '잠시 후 다시 확인해주세요.'
                : '로그인 후 계정 설정과 내가 보낸 수정 요청을 확인할 수 있습니다.'}
            </p>
            {auth.degraded ? (
              <button
                className="rd-btn primary"
                onClick={() => void auth.refreshAuth({ force: true })}
              >
                다시 확인
              </button>
            ) : (
              <Link className="rd-btn primary" href="/login" prefetch={false}>
                로그인하기
              </Link>
            )}
          </section>
        ) : (
          user && (
            <>
              {notice && (
                <p className={styles.notice} role="status">
                  {notice}
                </p>
              )}
              {auth.degraded && (
                <p className={styles.notice} role="status">
                  계정 정보 확인이 지연되고 있습니다.{' '}
                  <button type="button" onClick={() => void auth.refreshAuth({ force: true })}>
                    다시 확인
                  </button>
                </p>
              )}
              <div className={styles.grid}>
                <section className={`${styles.card} ${styles.profile}`}>
                  <div className={styles.avatar} aria-hidden="true">
                    {avatarFailed ? (
                      user.minecraft_name.slice(0, 1).toUpperCase()
                    ) : (
                      <ManagedImage
                        src={`https://mc-heads.net/avatar/${encodeURIComponent(user.minecraft_name)}/128`}
                        alt=""
                        onError={() => setAvatarFailed(true)}
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                          imageRendering: 'pixelated',
                          borderRadius: 18,
                        }}
                      />
                    )}
                  </div>
                  <h2>{user.minecraft_name}</h2>
                  <span className={styles.role}>
                    {auth.role === 'admin'
                      ? '관리자'
                      : auth.role === 'writer'
                        ? '작성자'
                        : '일반 회원'}
                  </span>
                  <p>위키에서 사용하는 프로필입니다.</p>
                  <button
                    type="button"
                    className="rd-btn secondary"
                    onClick={() => {
                      setNotice('');
                      setSetting('minecraft');
                    }}
                  >
                    닉네임 변경
                  </button>
                  <button
                    type="button"
                    className={styles.logout}
                    disabled={loggingOut}
                    onClick={() => void logout()}
                  >
                    {loggingOut ? '로그아웃 중…' : '로그아웃'}
                  </button>
                </section>
                <section className={styles.card}>
                  <h2>계정 정보</h2>
                  <dl className={styles.info}>
                    <div>
                      <dt>아이디</dt>
                      <dd>{user.username}</dd>
                    </div>
                    <div>
                      <dt>이메일</dt>
                      <dd>
                        {user.email}
                        <span className={styles.verified}>인증 완료</span>
                      </dd>
                    </div>
                    {user.created_at && (
                      <div>
                        <dt>가입일</dt>
                        <dd>{formatWikiDate(user.created_at).split(' ')[0]}</dd>
                      </div>
                    )}
                  </dl>
                  <div className={styles.securityRow}>
                    <div>
                      <h3>비밀번호</h3>
                      <p>변경하면 다른 기기의 기존 로그인이 해제됩니다.</p>
                    </div>
                    <button
                      className="rd-btn secondary"
                      type="button"
                      onClick={() => {
                        setNotice('');
                        setSetting('password');
                      }}
                    >
                      변경
                    </button>
                  </div>
                  <div className={styles.securityRow}>
                    <div>
                      <h3>모든 기기 로그아웃</h3>
                      <p>이 기기를 포함한 모든 로그인 상태를 해제합니다.</p>
                    </div>
                    <button
                      className="rd-btn secondary"
                      type="button"
                      onClick={() => {
                        setNotice('');
                        setSetting('sessions');
                      }}
                    >
                      로그인 해제
                    </button>
                  </div>
                </section>
              </div>
              <RevisionRequestsPanel />
              {setting && (
                <AccountSetting
                  kind={setting}
                  initialName={user.minecraft_name}
                  onClose={() => setSetting(null)}
                  onSaved={async (message, payload) => {
                    setSetting(null);
                    setNotice(message);
                    if (setting === 'sessions') {
                      auth.clearAuth();
                      router.push('/login');
                    } else if (payload?.user) {
                      auth.setAuthFromPayload({
                        loggedIn: true,
                        user: payload.user,
                        role: payload.user.role ?? auth.role,
                      });
                    } else {
                      await auth.refreshAuth({ force: true });
                    }
                  }}
                />
              )}
            </>
          )
        )}
      </main>
    </div>
  );
}

function AccountSetting({
  kind,
  initialName,
  onClose,
  onSaved,
}: {
  kind: Setting;
  initialName: string;
  onClose: () => void;
  onSaved: (message: string, payload?: any) => void | Promise<void>;
}) {
  const id = useId(),
    saving = useRef(false);
  const [name, setName] = useState(initialName),
    [current, setCurrent] = useState(''),
    [password, setPassword] = useState(''),
    [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const title =
    kind === 'minecraft'
      ? '닉네임 변경'
      : kind === 'password'
        ? '비밀번호 변경'
        : '모든 기기 로그아웃';
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving.current) return;
    if (
      kind === 'password' &&
      (password !== confirm || new TextEncoder().encode(password).length > 72)
    ) {
      setError(
        password !== confirm
          ? '새 비밀번호가 서로 일치하지 않습니다.'
          : '비밀번호는 UTF-8 기준 72바이트 이내로 입력해주세요.',
      );
      return;
    }
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      const r = await fetch(
        kind === 'minecraft'
          ? '/api/profile/minecraft-name'
          : kind === 'password'
            ? '/api/auth/password'
            : '/api/auth/logout-all',
        {
          method: kind === 'minecraft' ? 'PATCH' : kind === 'password' ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(
            kind === 'minecraft'
              ? { newName: name.trim() }
              : kind === 'password'
                ? { currentPassword: current, newPassword: password }
                : { currentPassword: current },
          ),
        },
      );
      const data = await r.json().catch(() => null);
      if (!r.ok) throw new Error(data?.error || '변경하지 못했습니다. 다시 시도해주세요.');
      await onSaved(data?.message || '변경했습니다.', data);
    } catch (e) {
      setError(e instanceof Error ? e.message : '서버에 연결하지 못했습니다.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  return (
    <ModalCard
      open
      title={title}
      width={500}
      onClose={() => {
        if (!saving.current) onClose();
      }}
      actions={
        <>
          <button type="button" className="rd-btn secondary" onClick={onClose} disabled={busy}>
            취소
          </button>
          <button type="submit" form={id} className="rd-btn primary" disabled={busy}>
            {busy ? '처리 중…' : kind === 'sessions' ? '모두 로그아웃' : '변경 사항 저장'}
          </button>
        </>
      }
    >
      <form id={id} onSubmit={submit} className={styles.form}>
        {kind === 'minecraft' ? (
          <>
            <p>
              위키에서 사용할 마인크래프트 닉네임을 변경합니다. 기존 자료의 관리 권한은 유지되며,
              다른 기기에서는 다시 로그인해야 합니다.
            </p>
            <label>
              마인크래프트 닉네임
              <input
                required
                pattern="[A-Za-z0-9_]{3,16}"
                minLength={3}
                maxLength={16}
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={busy}
                autoComplete="off"
              />
              <small>실제 존재하는 자바 에디션 닉네임 · 영문·숫자·밑줄 3~16자</small>
            </label>
          </>
        ) : (
          <>
            <p>
              {kind === 'sessions'
                ? '현재 비밀번호로 확인한 뒤 이 기기를 포함한 모든 로그인 상태를 해제합니다. 다시 로그인할 때는 기존 비밀번호를 사용하세요.'
                : '비밀번호를 변경한 뒤에도 이 기기의 로그인은 유지됩니다. 다른 기기는 다시 로그인해야 합니다.'}
            </p>
            <label>
              현재 비밀번호
              <input
                type="password"
                autoComplete="current-password"
                required
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                disabled={busy}
              />
            </label>
            {kind === 'password' && (
              <>
                <label>
                  새 비밀번호
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={busy}
                  />
                  <small>8자 이상 · UTF-8 기준 72바이트 이내</small>
                </label>
                <label>
                  새 비밀번호 확인
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    disabled={busy}
                  />
                </label>
              </>
            )}
          </>
        )}
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
      </form>
    </ModalCard>
  );
}
