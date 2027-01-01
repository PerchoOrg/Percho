'use client';

/**
 * An account for the list, made on its page once the shortlist has gone
 * (phase1643). Owner, 2026-12-31: 「应该也允许在网页里完成注册 这样就可以save了 之后可以
 * 用来做登陆」. The site and the app have one set of accounts, so the email and
 * password given here sign them in to the app, where the list, the
 * conversation and what they liked are then waiting: an app got from the
 * store knows nothing of the page it was got from.
 *
 * Email and password alone. Apple on the web needs setting up at Apple first;
 * Google was left out while the app had none (phase1614; back in phase1644).
 *
 * It is offered, never asked for: "Not now" puts it away for this list, and
 * everything on the page works without it.
 */
import { type ReactNode, useEffect, useState } from 'react';
import type { Words } from './words';

const GREEN = '#0E4534';
/** As `lib/zod/auth.ts` has it; importing that would put zod on every client's page. */
const MIN_PASSWORD = 8;
const FIELD = 'mt-2 w-full rounded-xl bg-[#F2F2F2] px-3 py-2.5 text-[16px] outline-none';
const WIDE = 'mt-3 w-full rounded-xl py-3 text-[16px] font-semibold text-white disabled:opacity-40';
const LINK = 'min-h-[44px] text-[15px] font-semibold';

/** Where "Not now" is remembered, a list at a time. */
const laterKey = (code: string) => `percho-picks-keep:${code}`;
const passedBy = (code: string): boolean => {
  try {
    return localStorage.getItem(laterKey(code)) !== null;
  } catch {
    return false;
  }
};

/** Loaded when the form is on the page: most readers never come to it. */
const auth = () => import('@/lib/supabase/client').then((m) => m.createClient().auth);

type Problem = 'taken' | 'noMatch' | 'failed';

export function KeepList({
  w,
  code,
  agentFirst,
  name,
  kept,
  onKept,
  onOffer,
  browser,
  children,
}: {
  w: Words;
  code: string;
  agentFirst: string;
  /** What the agent knows them by: the account's name too. */
  name: string | null;
  /** An account has this list already. */
  kept: boolean;
  onKept: () => void;
  /** Whether the offer is on the page: nothing else under it asks for an email meanwhile. */
  onOffer: (on: boolean) => void;
  /** This browser's id, which is whose the list is until an account is. */
  browser: () => string;
  /** The app's own offer: shown once this one is settled. */
  children: ReactNode;
}) {
  const [later, setLater] = useState(false);
  const [mode, setMode] = useState<'new' | 'known'>('new');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  /** The account this browser is signed in to, from a list before. */
  const [signedIn, setSignedIn] = useState<string | null>(null);
  /** The list went into an account on this visit: then it is the one this browser is signed in to. */
  const [keptHere, setKeptHere] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);

  useEffect(() => {
    setLater(passedBy(code));
    void auth()
      .then((a) => a.getSession())
      .then(({ data }) => setSignedIn(data.session?.user.email ?? null))
      .catch(() => undefined);
  }, [code]);

  const offered = !kept && !later;
  useEffect(() => {
    onOffer(offered);
    return () => onOffer(false);
  }, [offered, onOffer]);

  /** The list, and what was liked on it, is the account's from now on. */
  const keep = async (token: string | undefined): Promise<Problem | null> => {
    if (!token) return 'failed';
    const r = await fetch('/api/mobile/picks/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ code, browser: browser() }),
    });
    const said = r.ok ? ((await r.json()) as { kept?: boolean }) : null;
    return said?.kept ? null : 'failed';
  };
  const run = async (how: () => Promise<Problem | null>) => {
    setBusy(true);
    setProblem(null);
    const wrong = await how().catch((): Problem => 'failed');
    setBusy(false);
    setProblem(wrong);
    if (wrong) return;
    setKeptHere(true);
    onKept();
  };
  /** The account is somebody else's who used this browser, or another of theirs. */
  const signOut = async () => {
    setProblem(null);
    await auth()
      .then((a) => a.signOut({ scope: 'local' }))
      .catch(() => undefined);
    setSignedIn(null);
    setMode('known');
  };
  const submit = () =>
    run(async () => {
      const a = await auth();
      const who = { email: email.trim().toLowerCase(), password };
      const { data, error } =
        mode === 'new'
          ? await a.signUp({ ...who, options: { data: name ? { full_name: name } : {} } })
          : await a.signInWithPassword(who);
      if (error?.code === 'user_already_exists' || error?.code === 'email_exists') {
        setMode('known');
        return 'taken';
      }
      if (error) return error.code === 'invalid_credentials' ? 'noMatch' : 'failed';
      setSignedIn(data.user?.email ?? null);
      return keep(data.session?.access_token);
    });
  const keepHere = () =>
    run(async () => {
      const { data } = await (await auth()).getSession();
      return keep(data.session?.access_token);
    });

  if (kept)
    return (
      <>
        <p className="mt-4 text-[15px] font-semibold leading-[1.45]">{w.kept}</p>
        {signedIn && keptHere ? (
          <p className="mt-1 break-words text-[14px] leading-[1.45] text-[#5E5E5E]">
            {w.keptAs(signedIn)}
          </p>
        ) : null}
        {children}
      </>
    );
  if (later) return <>{children}</>;
  return (
    <div className="mt-4 border-t border-[#E2E2E2] pt-4">
      <h3 className="text-[17px] font-bold leading-tight">{w.keepTitle(agentFirst)}</h3>
      {signedIn ? (
        <>
          <p className="mt-1 break-words text-[14px] leading-[1.45] text-[#5E5E5E]">
            {w.signedInAs(signedIn)}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void keepHere()}
            className={WIDE}
            style={{ background: GREEN }}
          >
            {w.keepIt}
          </button>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <p className="mt-1 text-[14px] leading-[1.45] text-[#5E5E5E]">{w.keepLine(agentFirst)}</p>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={w.yourEmail}
            aria-label={w.yourEmail}
            autoComplete="username"
            className={`${FIELD} mt-3`}
          />
          <input
            type="password"
            required
            {...(mode === 'new' ? { minLength: MIN_PASSWORD } : {})}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={mode === 'new' ? w.newPassword : w.password}
            aria-label={mode === 'new' ? w.newPassword : w.password}
            autoComplete={mode === 'new' ? 'new-password' : 'current-password'}
            className={FIELD}
          />
          <button type="submit" disabled={busy} className={WIDE} style={{ background: GREEN }}>
            {mode === 'new' ? w.createAccount : w.signIn}
          </button>
        </form>
      )}
      {problem ? (
        <p role="alert" className="mt-2 text-[14px] leading-[1.45] text-[#B3261E]">
          {problem === 'taken' ? w.emailTaken : problem === 'noMatch' ? w.noMatch : w.sendFailed}
        </p>
      ) : null}
      <div className="mt-1 flex flex-wrap justify-between gap-x-4">
        <button
          type="button"
          onClick={() => {
            if (signedIn) return void signOut();
            setMode(mode === 'new' ? 'known' : 'new');
            setProblem(null);
          }}
          className={LINK}
          style={{ color: GREEN }}
        >
          {signedIn ? w.otherAccount : mode === 'new' ? w.haveAccount : w.noAccount}
        </button>
        <button
          type="button"
          onClick={() => {
            try {
              localStorage.setItem(laterKey(code), '1');
            } catch {
              // Storage is closed: it is offered again on the next visit.
            }
            setLater(true);
          }}
          className={`${LINK} text-[#5E5E5E]`}
        >
          {w.notNow}
        </button>
      </div>
    </div>
  );
}
