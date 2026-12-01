'use client';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth/AuthProvider';
import WikiHeader from '@/components/common/Header';
import ManagedImage from '@/components/common/ManagedImage';
import { ModalCard } from '@/components/common/Modal';
import AccountRecoveryModal, { type RecoveryKind } from '@/components/auth/AccountRecoveryModal';
import RevisionRequestsPanel from '@/components/wiki/RevisionRequestsPanel';
import { formatWikiDate } from '@/wiki/lib/wikiDate';
import styles from './account.module.css';

type Setting = 'minecraft' | 'password' | 'sessions';
function AccountIcon({ kind }: { kind: 'profile' | 'key' | 'logout' | 'mail' | 'arrow' }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {kind === 'profile' ? (
        <>
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5 21v-2a7 7 0 0 1 14 0v2" />
        </>
      ) : kind === 'key' ? (
        <>
          <circle cx="8" cy="9" r="4" />
          <path d="m11 12 9 9m-2-2 2-2m-5-1 2-2" />
        </>
      ) : kind === 'logout' ? (
        <>
          <path d="M10 4H5v16h5M11 12h10m-4-4 4 4-4 4" />
        </>
      ) : kind === 'mail' ? (
        <>
          <rect x="3" y="5" width="18" height="14" rx="3" />
          <path d="m4 7 8 6 8-6" />
        </>
      ) : (
        <path d="m9 5 7 7-7 7" />
      )}
    </svg>
  );
}
function AccountAction({
  kind,
  title,
  description,
  onClick,
}: {
  kind: 'profile' | 'key' | 'logout' | 'mail';
  title: string;
  description: string;
  onClick: () => void;
}) {
  const id = useId();
  return (
    <button
      type="button"
      className={styles.actionRow}
      onClick={onClick}
      aria-label={title}
      aria-describedby={id}
    >
      <span className={styles.actionIcon}>
        <AccountIcon kind={kind} />
      </span>
      <span className={styles.actionText}>
        <strong>{title}</strong>
        <small id={id}>{description}</small>
      </span>
      <span className={styles.arrow}>
        <AccountIcon kind="arrow" />
      </span>
    </button>
  );
}
export default function MyPage() {
  const auth = useAuth(),
    router = useRouter(),
    user = auth.user;
  const [setting, setSetting] = useState<Setting | null>(null),
    [recovery, setRecovery] = useState<RecoveryKind | null>(null),
    [deleting, setDeleting] = useState(false),
    [deleted, setDeleted] = useState(false),
    [notice, setNotice] = useState(''),
    [avatarFailed, setAvatarFailed] = useState(false),
    [loggingOut, setLoggingOut] = useState(false);
  useEffect(() => setAvatarFailed(false), [user?.minecraft_name]);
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
        <header className={styles.heading}>
          <div>
            <span>MY RDWIKI</span>
            <h1>마이페이지</h1>
            <p>나의 계정과 수정 요청을 한곳에서 관리하세요.</p>
          </div>
          <Link href="/wiki" prefetch={false}>
            위키로 돌아가기 <span aria-hidden="true">↗︎</span>
          </Link>
        </header>
        {notice && (
          <p className={styles.notice} role="status">
            {notice}
          </p>
        )}
        {auth.loading || !auth.hydrated ? (
          <section className={styles.card}>
            <p role="status">계정 정보를 불러오고 있습니다…</p>
          </section>
        ) : deleted ? (
          <section className={`${styles.card} ${styles.signedOut}`}>
            <span className={styles.largeIcon}>
              <AccountIcon kind="profile" />
            </span>
            <h2>회원 탈퇴가 완료되었습니다.</h2>
            <p>그동안 렌독위키를 이용해주셔서 감사합니다.</p>
            <Link className="rd-btn primary" href="/wiki" prefetch={false}>
              위키로 돌아가기
            </Link>
          </section>
        ) : !auth.loggedIn ? (
          <section className={`${styles.card} ${styles.signedOut}`}>
            <span className={styles.largeIcon}>
              <AccountIcon kind="profile" />
            </span>
            <h2>
              {auth.degraded ? '계정 정보를 확인하지 못했습니다.' : '로그인 후 이용해주세요.'}
            </h2>
            <p>
              {auth.degraded
                ? '잠시 후 다시 확인해주세요.'
                : '계정 설정과 내가 보낸 수정 요청을 확인할 수 있습니다.'}
            </p>
            {auth.degraded ? (
              <button
                type="button"
                className="rd-btn primary"
                onClick={() => void auth.refreshAuth({ force: true })}
              >
                다시 확인
              </button>
            ) : (
              <Link className="rd-btn primary" href="/login?next=%2Fmypage" prefetch={false}>
                로그인하기
              </Link>
            )}
            <div className={styles.recoveryLinks}>
              <button type="button" onClick={() => setRecovery('username')}>
                아이디 찾기
              </button>
              <span aria-hidden="true">·</span>
              <button type="button" onClick={() => setRecovery('password')}>
                비밀번호 찾기
              </button>
            </div>
          </section>
        ) : (
          user && (
            <>
              {auth.degraded && (
                <p className={styles.notice} role="status">
                  계정 정보 확인이 지연되고 있습니다.{' '}
                  <button type="button" onClick={() => void auth.refreshAuth({ force: true })}>
                    다시 확인
                  </button>
                </p>
              )}
              <section className={styles.profileBanner} aria-label="내 프로필">
                <div className={styles.avatar} aria-hidden="true">
                  {avatarFailed ? (
                    user.minecraft_name.slice(0, 1).toUpperCase()
                  ) : (
                    <ManagedImage
                      src={`https://mc-heads.net/avatar/${encodeURIComponent(user.minecraft_name)}/128`}
                      alt=""
                      onError={() => setAvatarFailed(true)}
                    />
                  )}
                </div>
                <div className={styles.profileIdentity}>
                  <span className={styles.role}>
                    {auth.role === 'admin'
                      ? '관리자'
                      : auth.role === 'writer'
                        ? '작성자'
                        : '일반 회원'}
                  </span>
                  <h2>{user.minecraft_name}</h2>
                  <p>@{user.username}</p>
                </div>
                <div className={styles.profileActions}>
                  <button
                    type="button"
                    className={styles.outlineButton}
                    onClick={() => {
                      setNotice('');
                      setSetting('minecraft');
                    }}
                  >
                    <AccountIcon kind="profile" />
                    닉네임 변경
                  </button>
                  <button
                    type="button"
                    className={styles.quietButton}
                    disabled={loggingOut}
                    onClick={() => void logout()}
                  >
                    <AccountIcon kind="logout" />
                    {loggingOut ? '로그아웃 중…' : '로그아웃'}
                  </button>
                </div>
              </section>
              <div className={styles.grid}>
                <section className={styles.card}>
                  <header className={styles.cardHeading}>
                    <span className={styles.cardIcon}>
                      <AccountIcon kind="profile" />
                    </span>
                    <div>
                      <h2>계정 정보</h2>
                      <p>렌독위키에 등록된 나의 정보입니다.</p>
                    </div>
                  </header>
                  <dl className={styles.info}>
                    <div>
                      <dt>아이디</dt>
                      <dd>{user.username}</dd>
                    </div>
                    <div>
                      <dt>이메일</dt>
                      <dd>
                        <span>{user.email}</span>
                        <span className={styles.verified}>✓ 인증 완료</span>
                      </dd>
                    </div>
                    {user.created_at && (
                      <div>
                        <dt>가입일</dt>
                        <dd>{formatWikiDate(user.created_at).split(' ')[0]}</dd>
                      </div>
                    )}
                  </dl>
                  <div className={styles.findAccount}>
                    <span>계정 정보가 기억나지 않나요?</span>
                    <div className={styles.recoveryLinks}>
                      <button type="button" onClick={() => setRecovery('username')}>
                        아이디 찾기
                      </button>
                      <span aria-hidden="true">·</span>
                      <button type="button" onClick={() => setRecovery('password')}>
                        비밀번호 찾기
                      </button>
                    </div>
                  </div>
                </section>
                <section className={styles.card}>
                  <header className={styles.cardHeading}>
                    <span className={styles.cardIcon}>
                      <AccountIcon kind="key" />
                    </span>
                    <div>
                      <h2>보안 및 계정 관리</h2>
                      <p>비밀번호와 로그인 상태를 관리하세요.</p>
                    </div>
                  </header>
                  <div className={styles.securityActions}>
                    <AccountAction
                      kind="key"
                      title="비밀번호 변경"
                      description="현재 비밀번호를 확인하고 새로 설정합니다."
                      onClick={() => {
                        setNotice('');
                        setSetting('password');
                      }}
                    />
                    <AccountAction
                      kind="logout"
                      title="모든 기기 로그아웃"
                      description="이 기기를 포함한 모든 기기에서 로그아웃합니다."
                      onClick={() => {
                        setNotice('');
                        setSetting('sessions');
                      }}
                    />
                  </div>
                  <div className={styles.deleteRow}>
                    <span>계정을 더 이상 사용하지 않으시나요?</span>
                    <button type="button" onClick={() => setDeleting(true)}>
                      회원 탈퇴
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
                    } else await auth.refreshAuth({ force: true });
                  }}
                />
              )}
              {deleting && (
                <DeleteAccountModal
                  name={user.minecraft_name}
                  onClose={() => setDeleting(false)}
                  onDeleted={() => {
                    setDeleting(false);
                    setDeleted(true);
                    setNotice('');
                    auth.clearAuth();
                  }}
                />
              )}
            </>
          )
        )}
      </main>
      {recovery && (
        <AccountRecoveryModal
          kind={recovery}
          email={user?.email || ''}
          username={user?.username || ''}
          onClose={() => setRecovery(null)}
        />
      )}
    </div>
  );
}
function DeleteAccountModal({
  name,
  onClose,
  onDeleted,
}: {
  name: string;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const id = useId(),
    sending = useRef(false);
  const [password, setPassword] = useState(''),
    [confirmed, setConfirmed] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/auth/me', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password, confirm: confirmed }),
        }),
        data = await r.json().catch(() => null);
      if (!r.ok) throw new Error(data?.error || '탈퇴하지 못했습니다.');
      onDeleted();
    } catch (error) {
      setError(error instanceof Error ? error.message : '서버 연결을 확인해주세요.');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  return (
    <ModalCard
      open
      title="회원 탈퇴"
      width={500}
      onClose={() => {
        if (!sending.current) onClose();
      }}
      actions={
        <>
          <button className="rd-btn secondary" type="button" disabled={busy} onClick={onClose}>
            취소
          </button>
          <button
            className="rd-btn danger"
            type="submit"
            form={id}
            disabled={busy || !confirmed || !password}
          >
            {busy ? '탈퇴 중…' : '회원 탈퇴'}
          </button>
        </>
      }
    >
      <form id={id} className={styles.form} onSubmit={submit}>
        <p>
          <strong>{name}</strong> 계정을 삭제합니다. 탈퇴한 계정은 복구할 수 없습니다.
        </p>
        <div className={styles.deleteNotice}>
          <p>아이디·이메일·비밀번호와 작성한 채팅이 삭제됩니다.</p>
          <p>
            작성한 문서·이미지 등 공용 자료와 수정 요청 기록은 유지됩니다. 공용 자료의 소유자명은
            ‘탈퇴한 회원’으로 변경됩니다.
          </p>
        </div>
        <label>
          현재 비밀번호
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            disabled={busy}
          />
        </label>
        <label className={styles.confirmDelete}>
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            required
            disabled={busy}
          />
          <span>탈퇴 시 삭제·유지되는 내용을 확인했습니다.</span>
        </label>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
      </form>
    </ModalCard>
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
                ? '현재 비밀번호로 확인한 뒤 이 기기를 포함한 모든 기기에서 로그아웃합니다. 다시 로그인할 때는 기존 비밀번호를 사용하세요.'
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
