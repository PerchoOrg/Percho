'use client';

import { FilmMark } from '@/app/_components/FilmMark';
import { FmlsDisclosure } from '@/app/_components/FmlsDisclosure';
import { FmlsLogo } from '@/app/_components/FmlsListingTag';
import { fetchAhead } from '@/app/_components/attach-hls';
/**
 * The page of an agent's Community Picks (phase888) — see `page.tsx`.
 *
 * Every answer the client gives is saved as it is given (a heart, a pass, a
 * note) and the page tells the agent's side what was looked at: the list
 * opened, a tour played, a home opened. Nothing waits on those calls; a
 * failed one leaves the page as the client left it.
 */
import type { SaidPage, SaidPlace } from '@/lib/picks/say';
import type { PickPageHome, PickPagePlace } from '@/lib/picks/server';
import { type PhoneBrowser, phoneBrowser } from '@/lib/share/phone';
import { fmlsNumberLabel } from '@percho/shared/fmls';
import type { Lang } from '@percho/shared/lang';
import {
  PASS_REASONS,
  type PassReason,
  type PersonSaid,
  answerSender,
  placeSaid,
} from '@percho/shared/picks';
import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppSheet, DotsGuide, useDoor } from './AppDoor';
import { PicksMap } from './ExploreMap';
import { Film } from './Film';
import { KeepList } from './KeepList';
import { PlaceExplore } from './PlaceExplore';
import { PlaceFacts } from './PlaceFacts';
import { AsWho, WhoSheet } from './WhoSheet';
import { WORDS, type Words } from './words';

type Verdict = PickPagePlace['reaction']['verdict'];

/** Apple's MapKit JS token, public by design; without it the page has no map of its picks. */
const MAPKIT_TOKEN = process.env.NEXT_PUBLIC_MAPKIT_TOKEN ?? '';

const passReasonOf = (value: string | null): PassReason | null =>
  PASS_REASONS.find((r) => r === value) ?? null;

const GREEN = '#0E4534';

/** How long a card stays on the screen before it counts as looked at. */
const VIEW_REST_MS = 1000;
/** A cover half in view for this long has its film fetched ahead: a flick past it costs nothing. */
const AHEAD_REST_MS = 300;

const BROWSER_KEY = 'percho-picks-browser';

/** The id while storage is closed: this visit's, at least, is one person's. */
let forThisVisit: string | undefined;

/**
 * A random id this browser keeps (phase1071), sent with every act on the page:
 * one phone's visits read as one visitor's, a browser that turns up on several
 * buyers' pages is ours, and what it answers is its person's own (phase1636).
 * Nothing in it says who. The server keeps it in a cookie too, which outlives
 * what Safari lets a page store; `fromCookie` puts it back.
 */
function browserId(fromCookie?: string | null): string {
  try {
    const id =
      fromCookie ??
      localStorage.getItem(BROWSER_KEY) ??
      forThisVisit ??
      crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    forThisVisit = id;
    localStorage.setItem(BROWSER_KEY, id);
    return id;
  } catch {
    forThisVisit ??= fromCookie ?? crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    return forThisVisit;
  }
}

/** Whether this browser has been on one of these pages, by its own storage. */
function knownHere(): boolean {
  try {
    return localStorage.getItem(BROWSER_KEY) !== null;
  } catch {
    return false;
  }
}

/** This page with whose it is said on the address, which the page takes off again (`useDoor`). */
const asMine = () => `${window.location.pathname}?me=${browserId()}`;

/** The answer's status; 0 when nothing came back. */
function postFor(code: string, path: string, body: Record<string, unknown>): Promise<number> {
  return fetch(`/api/picks/${code}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, browser: browserId() }),
  })
    .then((r) => r.status)
    .catch(() => 0);
}

const post = (code: string, path: string, body: Record<string, unknown>): Promise<boolean> =>
  postFor(code, path, body).then((status) => status === 200);

/** An answer that waits for its person to say who they are. */
type Unsaid = { path: string; body: Record<string, unknown> };

/**
 * Asks who is answering, when the page has to know first: true when it asked,
 * and the answer goes once they have said.
 */
const AskWho = createContext<(answer: Unsaid) => boolean>(() => false);

/**
 * The agent looking at their own list (`?preview=1`, phase911; owner: 「preview
 * as client」): the page as the client sees it, but nothing tapped is sent —
 * the list is not marked opened, no heart or note reaches the agent's side.
 */
const Previewing = createContext(false);

/**
 * The others on this link and what they said, and the reader's own name (owner,
 * 2026-12-31: 「所有人都可以在同一个 link 上看到其他人的这个输入…看到谁谁谁点赞，以及谁谁谁
 * 说了什么话」). Each place's card draws its own (`Everybody`).
 */
const OnThisLink = createContext<{ others: readonly PersonSaid[]; name: string | null }>({
  others: [],
  name: null,
});

/** The page's words (`./words.ts`). */
const PageWords = createContext<Words>(WORDS.en);

function usePost(code: string) {
  const previewing = useContext(Previewing);
  return (path: string, body: Record<string, unknown>): Promise<boolean> =>
    previewing ? Promise.resolve(true) : post(code, path, body);
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');

const money = (n: number) => `$${n.toLocaleString('en-US')}`;

/** What a browser calls each language, so it picks the right face and reads it aloud right. */
const HTML_LANG: Record<Lang, string> = { en: 'en', zh: 'zh-Hans', ko: 'ko', es: 'es', vi: 'vi' };

/** What the homes of a list are: that fit, in the budget, or for sale where it asks nothing of them. */
type HomesSaid = 'fit' | 'budget' | 'any';

/** Where "Continue on the web" is remembered, a list at a time. */
const onWebKey = (code: string) => `percho-picks-web:${code}`;

const passedBy = (code: string): boolean => {
  try {
    return localStorage.getItem(onWebKey(code)) !== null;
  } catch {
    return false;
  }
};

export function PicksView({
  page,
  preview,
  browser,
  me,
}: {
  page: SaidPage;
  preview: boolean;
  /** This browser's id, off the cookie. */
  browser: string | null;
  /** The browser this link was handed on from: the same person (phase1636). */
  me: string | null;
}) {
  const { lang, who } = page;
  useEffect(() => {
    // A browser that keeps no cookie was here before all the same: its page again, as its own.
    if (!preview && !browser && !me && who.is === 'ask' && knownHere())
      return window.location.replace(asMine());
    browserId(browser);
    if (!preview) void post(page.code, 'seen', me ? { me } : {});
  }, [page.code, preview, browser, me, who.is]);

  // The app's sheet first, where there is an app to offer and they have not
  // gone on without it; then, on a link that is not plainly theirs, who they are.
  const [phone, setPhone] = useState<PhoneBrowser>('none');
  const [sheet, setSheet] = useState<'app' | 'who' | null>(null);
  const [asking, setAsking] = useState<Unsaid | null>(null);
  const door = useDoor(phone, browserId);
  const asks = !preview && who.is === 'ask';
  useEffect(() => {
    if (preview) return;
    const on = phoneBrowser(navigator.userAgent, navigator.maxTouchPoints);
    setPhone(on);
    setSheet(on !== 'none' && !passedBy(page.code) ? 'app' : asks ? 'who' : null);
  }, [page.code, preview, asks]);
  const goOnHere = () => {
    try {
      localStorage.setItem(onWebKey(page.code), '1');
    } catch {
      // Storage is closed: it is asked again on the next visit.
    }
    door.closeGuide();
    setSheet(asks ? 'who' : null);
  };
  const askWho = useCallback(
    (answer: Unsaid) => {
      if (!asks) return false;
      setAsking(answer);
      setSheet('who');
      return true;
    },
    [asks],
  );
  /** Said who they are: what they had just answered goes on their list, and the page is theirs. */
  const heard = useRef<string | null>(null);
  const sayWho = async (say: { id: string } | { name: string }) => {
    const called = JSON.stringify(say);
    // Tried again for the answer alone: a name said twice is a second person's.
    const status = heard.current === called ? 200 : await postFor(page.code, 'who', say);
    if (status !== 200) return status === 409 ? ('taken' as const) : ('failed' as const);
    if (name === null && !asks && 'name' in say) {
      // The list was theirs already, and has a name now.
      setName(say.name);
      setSheet(null);
      return 'ok' as const;
    }
    const went = asking ? await postFor(page.code, asking.path, asking.body) : 200;
    // 403: messages are off between the two, which the page says at the next try.
    if (went !== 200 && went !== 403) {
      heard.current = called;
      return 'failed' as const;
    }
    window.location.replace(asMine());
    return 'ok' as const;
  };

  const [name, setName] = useState(who.name);
  // On a link for anyone the first answer asks nothing and is kept; then, once
  // a visit, their name, for the others to know whose it is.
  const askedName = useRef(false);
  const askName = () => {
    if (preview || asks || name !== null || askedName.current) return;
    askedName.current = true;
    setSheet('who');
  };

  /** The agent's name for them is theirs: they said so, or answered under it. */
  const [sure, setSure] = useState(who.is !== 'free');
  const yes = async (id: string) => {
    if ((await postFor(page.code, 'who', { id })) === 200) setSure(true);
    // Somebody was faster, or it did not go through: the page as it is now.
    else window.location.replace(asMine());
  };

  // Come back to after a while, it has what the others said since.
  const [others, setOthers] = useState(page.others);
  useEffect(() => {
    const onShow = () => {
      if (document.visibilityState !== 'visible') return;
      void fetch(`/api/picks/${page.code}/others?browser=${browserId()}`)
        .then(async (r) => r.ok && setOthers(((await r.json()) as typeof page).others))
        .catch(() => undefined);
    };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [page.code]);
  const onThisLink = useMemo(() => ({ others, name }), [others, name]);

  const { agent } = page;
  const communities = page.places.filter((p) => p.kind === 'community').length;
  const agentFirst = agent.name.split(' ')[0] ?? agent.name;
  // Each card keeps its own answer; the page keeps the count of them for the send box.
  const [verdicts, setVerdicts] = useState<Record<string, Verdict>>(() =>
    Object.fromEntries(page.places.map((p) => [p.id, p.reaction.verdict])),
  );
  // Any answer given since the last send: a heart, a reason, a note.
  const [unsent, setUnsent] = useState(!page.answersSent);
  const [mapOpen, setMapOpen] = useState(false);
  /** An account has this list: it had before, or one was made here (phase1643). */
  const [kept, setKept] = useState(page.kept);
  /** An account is being offered, which asks for an email: Follow, which asks for one too, waits. */
  const [offering, setOffering] = useState(false);
  const cities = page.places.length - communities;
  const w = WORDS[lang];
  const send = (path: string, body: Record<string, unknown>) =>
    preview ? Promise.resolve(true) : post(page.code, path, body);
  // Kept across renders: the map is drawn again whenever its points are new ones.
  const points = useMemo(
    () =>
      page.places.flatMap((p, i) =>
        p.at ? [{ id: p.slug, name: p.name, n: i + 1, ...p.at }] : [],
      ),
    [page.places],
  );
  /** Once the shortlist has gone: an account for it, and then the app. */
  const keepAnd = (app: ReactNode): ReactNode =>
    preview ? (
      app
    ) : (
      <KeepList
        w={w}
        code={page.code}
        agentFirst={agentFirst}
        name={name}
        kept={kept}
        onKept={() => setKept(true)}
        onOffer={setOffering}
        browser={() => browserId()}
      >
        {app}
      </KeepList>
    );
  const homesSaid: HomesSaid = page.homesFit ? 'fit' : page.homesAny ? 'any' : 'budget';
  // The map and the reasons for a pass are a buyer's own page's.
  const hasMap = page.homesAre === 'brief' && MAPKIT_TOKEN !== '' && points.length > 1;
  return (
    <Previewing.Provider value={preview}>
      <PageWords.Provider value={w}>
        <AskWho.Provider value={askWho}>
          <OnThisLink.Provider value={onThisLink}>
            {/* Korean breaks between words, not inside one. */}
            <main
              lang={HTML_LANG[lang]}
              className={`min-h-[100dvh] bg-white text-[#111] ${lang === 'ko' ? 'break-keep' : ''}`}
            >
              {preview ? (
                <p
                  className="bg-[#E2EDE7] px-4 py-2 text-center text-[13px] font-semibold"
                  style={{ color: GREEN }}
                >
                  Preview: the page {page.clientName} sees. Nothing you tap here is saved.
                </p>
              ) : null}
              <header className="sticky top-0 z-10 border-b border-[#E2E2E2] bg-white/95 backdrop-blur">
                {/* The buttons take a line of their own where a language's words leave the name no room. */}
                <div className="mx-auto flex max-w-[560px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
                  <Face agent={agent} size={40} />
                  <div className="min-w-[96px] flex-1">
                    <p className="truncate text-[15px] font-semibold leading-tight">{agent.name}</p>
                    {agent.brokerage ? (
                      <p className="truncate text-[12px] text-[#5E5E5E]">{agent.brokerage}</p>
                    ) : null}
                  </div>
                  {/* Passed by once, the app is offered here and no longer over the page. */}
                  {phone !== 'none' && sheet !== 'app' ? (
                    <button
                      type="button"
                      onClick={door.get}
                      className="shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold text-white"
                      style={{ background: GREEN }}
                    >
                      {w.getApp}
                    </button>
                  ) : null}
                  <div className="flex gap-1.5">
                    {agent.phone ? (
                      <>
                        <Pill href={`sms:${agent.phone}`}>{w.text}</Pill>
                        <Pill href={`tel:${agent.phone}`}>{w.call}</Pill>
                      </>
                    ) : null}
                    <Pill href={`mailto:${agent.email}`}>{w.email}</Pill>
                  </div>
                </div>
              </header>

              <div className="mx-auto max-w-[560px] px-4 pb-16 pt-4">
                {/* The agent has written to this client in the app, where the page does
              not carry a conversation (phase1173; owner, 2026-12-22: 「网页不负责对话
              要对话需要下载」, and 「要」 to this band): that there is a message, and
              where the app is. Nothing of what was written. */}
                {page.messageWaiting && phone !== 'none' ? (
                  <a
                    href="/app?s=picks-message"
                    className="mb-5 flex items-center gap-3 rounded-2xl bg-[#E2EDE7] py-3 pl-3.5 pr-3"
                  >
                    <span className="min-w-0 flex-1">
                      <span
                        className="block text-[15px] font-semibold leading-tight"
                        style={{ color: GREEN }}
                      >
                        {w.messageWaiting(agentFirst)}
                      </span>
                      <span className="mt-1 block text-[13px] leading-snug text-[#5E5E5E]">
                        {w.messageHow}
                      </span>
                    </span>
                    <span
                      className="shrink-0 rounded-full px-3.5 py-2 text-[15px] font-semibold text-white"
                      style={{ background: GREEN }}
                    >
                      {w.getApp}
                    </span>
                  </a>
                ) : null}

                {/* A letter from the agent (phase893; owner: 「title 和note再想想更显得
            诚意一些」): their picture, the title, the note in their words. */}
                <Face agent={agent} size={64} />
                <h1 className="mt-3 text-[24px] font-bold leading-tight [text-wrap:balance]">
                  {page.title}
                </h1>
                {page.note ? (
                  <p className="mt-3 whitespace-pre-line text-[16px] leading-[1.55]">{page.note}</p>
                ) : null}
                {page.criteria.length > 0 ? (
                  <p className="mt-3 text-[13px] text-[#5E5E5E]">{page.criteria.join(' · ')}</p>
                ) : null}

                <p className="mt-3 text-[13px] leading-[1.45] text-[#5E5E5E]">{w.everyoneSees}</p>
                {preview || asks || name === null ? null : (
                  <AsWho
                    w={w}
                    name={name}
                    asks={!sure}
                    onYes={() => yes(who.names[0]?.id ?? '')}
                    onOther={() => setSheet('who')}
                  />
                )}

                {/* Where the picks are, all on one map (phase1063); a number is its card's. */}
                {hasMap ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (!mapOpen) void send('event', { kind: 'map' });
                        setMapOpen((o) => !o);
                      }}
                      aria-expanded={mapOpen}
                      className="mt-4 flex min-h-[48px] w-full items-center justify-center rounded-xl border-[1.5px] text-[15px] font-semibold"
                      style={{ color: GREEN, borderColor: GREEN }}
                    >
                      {w.seeMap(points.length)} {mapOpen ? '▾' : '›'}
                    </button>
                    {mapOpen ? (
                      <div className="mt-2 h-[340px] overflow-hidden rounded-2xl border border-[#E2E2E2]">
                        <PicksMap
                          token={MAPKIT_TOKEN}
                          points={points}
                          anchor={page.anchor}
                          outlines={page.cityLimits}
                          failedLine={w.mapFailed}
                        />
                      </div>
                    ) : null}
                  </>
                ) : null}

                {/* What this buyer asked that no card answers (phase1063.13), in the page's language. */}
                {page.blocks.map((block) => (
                  <FactsBlock key={block.title.en} block={block} />
                ))}

                <div className="mt-5 space-y-5">
                  {page.places.map((place, i) => (
                    <PlaceCard
                      key={place.id}
                      code={page.code}
                      lang={lang}
                      place={place}
                      number={hasMap && place.at ? i + 1 : null}
                      agent={agent}
                      mark={page.mark}
                      homesAre={page.homesAre}
                      homesSaid={homesSaid}
                      onVerdict={(v) => setVerdicts((all) => ({ ...all, [place.id]: v }))}
                      onAnswer={() => {
                        setUnsent(true);
                        setSure(true);
                      }}
                      onKept={askName}
                    />
                  ))}
                </div>

                {/* On every list since phase1636 (owner, 2026-12-31: 「没有看到这个 Send
              Short List 的这个选项」); a buyer's own page alone had it before. */}
                <SendAnswers
                  agentFirst={agentFirst}
                  verdicts={Object.values(verdicts)}
                  unsent={unsent}
                  sentBefore={page.answersSentBefore}
                  name={name}
                  asksName={!preview && name === null && who.is !== 'ask'}
                  onNotMe={preview || who.is === 'ask' ? null : () => setSheet('who')}
                  onSend={async (said) => {
                    if (askWho({ path: 'answer', body: {} })) return null;
                    if (preview) return true;
                    const status = await postFor(page.code, 'answer', said ? { name: said } : {});
                    if (status === 403) return 'off';
                    const ok = status === 200;
                    if (ok) setUnsent(false);
                    if (ok && said) setName(said);
                    return ok;
                  }}
                  after={keepAnd(
                    phone === 'none' ? null : (
                      <div className="mt-4 border-t border-[#E2E2E2] pt-4">
                        <h3 className="text-[17px] font-bold leading-tight">
                          {w.answerInApp(agentFirst)}
                        </h3>
                        <p className="mt-1 text-[14px] leading-[1.45] text-[#5E5E5E]">
                          {w.answerLine}
                        </p>
                        <button
                          type="button"
                          onClick={door.open}
                          className="mt-3 w-full rounded-xl py-3 text-[16px] font-semibold text-white"
                          style={{ background: GREEN }}
                        >
                          {w.openApp}
                        </button>
                        <p className="mt-2 text-center text-[13px] text-[#5E5E5E]">{w.linkKeeps}</p>
                      </div>
                    ),
                  )}
                />

                {/* New homes are a community's; a list of cities alone has none to follow (phase916). */}
                {communities > 0 && !offering ? (
                  <Follow
                    code={page.code}
                    count={communities}
                    agentFirst={agentFirst}
                    said={homesSaid}
                  />
                ) : null}

                <FmlsDisclosure variant="results" className="mt-8" />
              </div>
            </main>
            {door.guide ? (
              <DotsGuide w={w} onSkip={goOnHere} />
            ) : sheet === 'app' ? (
              <AppSheet
                w={w}
                agentFirst={agentFirst}
                communities={communities}
                cities={cities}
                door={door}
                onSkip={goOnHere}
              />
            ) : sheet === 'who' ? (
              <WhoSheet
                w={w}
                names={who.names.filter((n) => n.name !== name)}
                onSay={sayWho}
                onClose={() => {
                  setAsking(null);
                  setSheet(null);
                }}
              />
            ) : null}
          </OnThisLink.Provider>
        </AskWho.Provider>
      </PageWords.Provider>
    </Previewing.Provider>
  );
}

/** A small table of facts written for one buyer. */
function FactsBlock({ block }: { block: SaidPage['blocks'][number] }) {
  const say = (line: { en: string }) => line.en;
  return (
    <section className="mt-5 overflow-hidden rounded-2xl border border-[#E2E2E2]">
      <h2 className="px-3.5 pt-3 text-[17px] font-bold leading-tight">{say(block.title)}</h2>
      <div className="overflow-x-auto px-3.5 pb-3 pt-2">
        <table className="w-full border-collapse text-left text-[14px]">
          {block.columns.length > 0 ? (
            <thead>
              <tr className="text-[12px] text-[#5E5E5E]">
                <th className="py-1 pr-3 font-medium" />
                {block.columns.map((c) => (
                  <th key={c.en} className="py-1 pr-3 font-semibold">
                    {say(c)}
                  </th>
                ))}
              </tr>
            </thead>
          ) : null}
          <tbody>
            {block.rows.map((row) => (
              <tr key={row.label.en} className="border-t border-[#EDEDED] align-top">
                <th className="py-1.5 pr-3 font-medium text-[#5E5E5E]">{say(row.label)}</th>
                {row.values.map((v, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: a fixed row of cells, two may read alike
                  <td key={i} className="py-1.5 pr-3 font-semibold">
                    {say(v)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {block.source ? (
          <p className="mt-2 text-[11px] leading-[1.4] text-[#737373]">{say(block.source)}</p>
        ) : null}
      </div>
    </section>
  );
}

/** The agent's picture, or their initials on the green's pale ground. */
function Face({ agent, size }: { agent: SaidPage['agent']; size: number }) {
  return agent.photoUrl ? (
    <img
      src={agent.photoUrl}
      alt=""
      width={size}
      height={size}
      className="shrink-0 rounded-full object-cover"
      style={{ width: size, height: size }}
    />
  ) : (
    <span
      className="flex shrink-0 items-center justify-center rounded-full bg-[#D9E3DE] font-bold"
      style={{ width: size, height: size, color: GREEN, fontSize: Math.round(size * 0.36) }}
    >
      {initials(agent.name)}
    </span>
  );
}

function Pill({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      className="shrink-0 rounded-full border-[1.5px] px-3 py-1 text-[13px] font-semibold"
      style={{ borderColor: GREEN, color: GREEN }}
    >
      {children}
    </a>
  );
}

function PlaceCard({
  code,
  lang,
  place,
  number,
  agent,
  mark,
  homesAre,
  homesSaid,
  onVerdict,
  onAnswer,
  onKept,
}: {
  code: string;
  lang: Lang;
  place: SaidPlace;
  /** Its number on the page's map of the picks; null when the page has no map. */
  number: number | null;
  agent: SaidPage['agent'];
  mark: boolean;
  homesAre: SaidPage['homesAre'];
  homesSaid: HomesSaid;
  onVerdict: (v: Verdict) => void;
  /** An answer of any kind was given: what was sent to the agent is no longer all of it. */
  onAnswer: () => void;
  /** The server has one of this card's answers. */
  onKept: () => void;
}) {
  const [playing, setPlaying] = useState(false);
  const [homesOpen, setHomesOpen] = useState(false);
  const [verdict, setVerdict] = useState<Verdict>(place.reaction.verdict);
  const [passReason, setPassReason] = useState(passReasonOf(place.reaction.passReason));
  const w = useContext(PageWords);
  const [note, setNote] = useState(place.reaction.note ?? '');
  const [saved, setSaved] = useState(place.reaction.note ?? '');
  const [writing, setWriting] = useState(false);
  const send = usePost(code);
  const previewing = useContext(Previewing);
  const askWho = useContext(AskWho);

  // The card come to rest on the screen, told once a visit (phase1071): half
  // of it in view for a second — a flick past it to the foot of the page is
  // not a look. It tells a card passed over from one never scrolled to.
  const card = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = card.current;
    if (previewing || !el || typeof IntersectionObserver === 'undefined') return;
    let rest: ReturnType<typeof setTimeout> | undefined;
    const watcher = new IntersectionObserver(
      ([entry]) => {
        clearTimeout(rest);
        if (!entry?.isIntersecting) return;
        rest = setTimeout(() => {
          watcher.disconnect();
          void post(code, 'event', { kind: 'view', placeId: place.id });
        }, VIEW_REST_MS);
      },
      { threshold: 0.5 },
    );
    watcher.observe(el);
    return () => {
      clearTimeout(rest);
      watcher.disconnect();
    };
  }, [code, place.id, previewing]);

  // The opening of its tour is here before the tap (phase1634). The cover is
  // watched, not the card: a card can be taller than two screens.
  const cover = useRef<HTMLButtonElement | null>(null);
  const film = place.film?.url;
  useEffect(() => {
    const el = cover.current;
    if (!film || !el || typeof IntersectionObserver === 'undefined') return;
    let rest: ReturnType<typeof setTimeout> | undefined;
    const watcher = new IntersectionObserver(
      ([entry]) => {
        clearTimeout(rest);
        if (!entry?.isIntersecting) return;
        rest = setTimeout(() => {
          watcher.disconnect();
          fetchAhead(film);
        }, AHEAD_REST_MS);
      },
      { threshold: 0.5 },
    );
    watcher.observe(el);
    return () => {
      clearTimeout(rest);
      watcher.disconnect();
    };
  }, [film]);

  // What the server has, for an answer that does not get there (phase1586):
  // it is tried again, and then the card goes back to this and says so.
  const kept = useRef({ verdict, passReason, note: saved });
  const [sendAnswer] = useState(() => answerSender());
  const [sendNote] = useState(() => answerSender());
  const [notSent, setNotSent] = useState(false);

  const show = (v: Verdict, why: PassReason | null) => {
    setVerdict(v);
    setPassReason(why);
    onVerdict(v);
  };
  const answer = async (v: Verdict, why: PassReason | null, reason = false) => {
    if (askWho({ path: 'react', body: { communityId: place.id, verdict: v } })) return;
    show(v, why);
    setNotSent(false);
    onAnswer();
    const went = await sendAnswer(() =>
      send('react', {
        communityId: place.id,
        // A reason goes alone once its pass is there.
        ...(reason ? { passReason: why } : {}),
        ...(reason && kept.current.verdict === 'pass' ? {} : { verdict: v }),
      }),
    );
    if (went === 'sent') {
      kept.current = { ...kept.current, verdict: v, passReason: why };
      if (v !== null) onKept();
    }
    if (went !== 'failed') return;
    show(kept.current.verdict, kept.current.passReason);
    setNotSent(true);
  };
  const choose = (v: Exclude<Verdict, null>) => void answer(verdict === v ? null : v, null);
  const chooseReason = (r: PassReason) => void answer('pass', passReason === r ? null : r, true);
  const fit = homesAre === 'brief';
  const saveNote = async () => {
    const text = note.trim();
    if (askWho({ path: 'react', body: { communityId: place.id, note: text || null } })) return;
    setSaved(text);
    setWriting(false);
    setNotSent(false);
    onAnswer();
    const went = await sendNote(() => send('react', { communityId: place.id, note: text || null }));
    if (went === 'sent') {
      kept.current = { ...kept.current, note: text };
      if (text) onKept();
    }
    if (went !== 'failed') return;
    // The words stay in the box, to be sent again.
    setSaved(kept.current.note);
    setWriting(true);
    setNotSent(true);
  };

  const homes = place.homesInBudget;
  const outside = place.homesAll - homes.length;
  const freshCount = homes.filter((h) => h.isNew).length;

  return (
    // The id is what a follower's email links to (phase950).
    <article
      ref={card}
      id={place.slug}
      className="relative scroll-mt-4 overflow-hidden rounded-2xl border border-[#E2E2E2]"
    >
      {/* New homes here since the agent last sent (phase951; owner: 「右上角标记一个new」). */}
      {freshCount > 0 ? (
        <span
          className="pointer-events-none absolute top-3 right-3 z-10 rounded-md px-2 py-0.5 text-[13px] font-extrabold tracking-wide text-white"
          style={{ background: GREEN }}
        >
          {w.isNew}
        </span>
      ) : null}
      {playing && place.film ? (
        <div className="relative">
          <Film
            url={place.film.url}
            subtitles={place.subtitles}
            lang={lang}
            onStart={() => void send('seen', { communityId: place.id, watched: true })}
            onReach={(pct) => void send('event', { kind: 'watch', placeId: place.id, pct })}
          />
          {mark ? <FilmMark /> : null}
        </div>
      ) : (
        <button
          ref={cover}
          type="button"
          onClick={() => place.film && setPlaying(true)}
          className="relative block aspect-[4/3] w-full bg-[#ddd] bg-cover bg-center text-left"
          style={{ backgroundImage: `url(${place.cover})` }}
          aria-label={`${place.kind === 'city' ? w.exploreCity : w.exploreCommunity}: ${place.name}`}
        >
          {/* Owner: 「watch tour改成explore this neighborhood」. The film's length
              beside his words (phase1071) is what says it is a film: the first
              buyer opened the homes of seven communities and played one of
              their tours. */}
          {place.film ? (
            <span className="absolute bottom-3 left-3 flex items-center gap-2 rounded-full bg-black/65 py-2 pr-4 pl-3 text-[15px] font-semibold text-white">
              <PlayIcon />
              {place.kind === 'city' ? w.exploreCity : w.exploreCommunity}
              {place.film.seconds ? (
                <span className="font-medium tabular-nums opacity-85">
                  · {w.filmLength(place.film.seconds)}
                </span>
              ) : null}
            </span>
          ) : null}
        </button>
      )}

      <div className="px-3.5 pb-3.5 pt-3">
        <h2 className="text-[19px] font-bold leading-tight">
          {number !== null ? (
            <span
              className="mr-2 inline-flex h-[24px] min-w-[24px] items-center justify-center rounded-full px-1 align-[2px] text-[13px] font-bold text-white"
              style={{ background: GREEN }}
            >
              {number}
            </span>
          ) : null}
          {place.name}
        </h2>
        <p className="text-[13px] text-[#5E5E5E]">{place.place}</p>
        {place.basis.length > 0 ? (
          <p className="mt-1 text-[13px] font-semibold" style={{ color: GREEN }}>
            {place.basis.join(' · ')}
          </p>
        ) : null}
        {place.reason ? (
          <div className="mt-2 flex items-start gap-2 rounded-lg bg-[#F2F2F2] px-2.5 py-2">
            <Face agent={agent} size={22} />
            <p className="text-[14px] leading-[1.45]">“{place.reason}”</p>
          </div>
        ) : null}

        {/* The feed card's four, two to a row (phase1121). */}
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          {place.price ? <Figure value={place.price} label={w.medianPrice} /> : null}
          {place.figures.slice(0, 3).map((f) => (
            <Figure key={f.label} value={f.value} label={f.label} />
          ))}
        </div>

        {place.placeFacts ? <PlaceFacts facts={place.placeFacts} w={w} /> : null}

        {/* A city (phase916) is its film, figures and answers; homes are its communities'. */}
        {/* The homes are a button of their own, first under the figures (phase926;
            owner: 「把 xx homes for sale in your budget 做成一个button 放在highlights
            / map / tool 上面」). */}
        {place.kind === 'city' ? null : homes.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              if (!homesOpen) void send('event', { kind: 'homes', placeId: place.id });
              setHomesOpen((o) => !o);
            }}
            aria-expanded={homesOpen}
            className="mt-3 flex min-h-[48px] w-full items-center justify-center rounded-xl border-[1.5px] text-[15px] font-semibold"
            style={{ color: GREEN, borderColor: GREEN }}
          >
            {/* How many, and how many of them are new (phase951). */}
            {homesSaid === 'fit'
              ? w.homesFit(homes.length, freshCount)
              : homesSaid === 'any'
                ? w.homesForSale(homes.length, freshCount)
                : w.homesInBudget(homes.length, freshCount)}{' '}
            {homesOpen ? '▾' : '›'}
          </button>
        ) : (
          <p className="mt-3 text-[14px] text-[#5E5E5E]">
            {homesSaid === 'fit'
              ? w.noHomesFit
              : homesSaid === 'any'
                ? w.noHomesForSale
                : w.noHomesInBudget}
          </p>
        )}
        {homesOpen ? (
          <div className="mt-1">
            {homes.map((h) => (
              <HomeRow
                key={h.id}
                home={h}
                showBuilt={fit}
                onOpen={() => void send('seen', { communityId: place.id, homeId: h.id })}
              />
            ))}
            {outside > 0 && homesSaid !== 'any' ? (
              <p className="pt-2 text-[13px] text-[#5E5E5E]">
                {homesSaid === 'fit' ? w.moreOutside(outside) : w.moreOutsideBudget(outside)}
              </p>
            ) : null}
          </div>
        ) : null}

        {/* Four answers in the row of three: a size down on a narrow phone, each word on one line. */}
        <div className="mt-4 flex gap-2 [&>button]:whitespace-nowrap max-[399px]:[&>button]:text-[13px]">
          <Choice
            on={verdict === 'like'}
            onClick={() => choose('like')}
            tone="like"
            icon={<HeartIcon filled={verdict === 'like'} />}
          >
            {w.like}
          </Choice>
          {/* A third answer (phase1063), on every list since phase1636. */}
          <Choice
            on={verdict === 'maybe'}
            onClick={() => choose('maybe')}
            tone="maybe"
            icon={<QuestionIcon />}
          >
            {w.maybe}
          </Choice>
          <Choice
            on={verdict === 'pass'}
            onClick={() => choose('pass')}
            tone="pass"
            icon={<CrossIcon />}
          >
            {w.pass}
          </Choice>
          <Choice
            on={writing || saved !== ''}
            onClick={() => setWriting((w) => !w)}
            tone="note"
            icon={<PencilIcon />}
          >
            {w.note}
          </Choice>
        </div>
        {/* Why not, in one tap — what the agent learns most from (phase1063). */}
        {fit && verdict === 'pass' ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {PASS_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => chooseReason(r)}
                aria-pressed={passReason === r}
                className={`min-h-[36px] rounded-full border-[1.5px] px-3 text-[13px] font-semibold ${passReason === r ? 'border-[#111] bg-[#111] text-white' : 'border-[#E2E2E2] text-[#111]'}`}
              >
                {w.passReason[r]}
              </button>
            ))}
          </div>
        ) : null}
        {saved && !writing ? (
          <p className="mt-2 rounded-lg bg-[#F2F2F2] px-3 py-2 text-[14px] leading-[1.45]">
            {saved}
          </p>
        ) : null}
        {writing ? (
          <div className="mt-2">
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={1000}
              rows={3}
              placeholder={w.notePlaceholder(place.name)}
              className="w-full rounded-lg bg-[#F2F2F2] px-3 py-2 text-[16px] outline-none"
            />
            <button
              type="button"
              onClick={() => void saveNote()}
              className="mt-1.5 w-full rounded-xl py-2.5 text-[15px] font-semibold text-white"
              style={{ background: GREEN }}
            >
              {w.saveNote}
            </button>
          </div>
        ) : null}

        {notSent ? <p className="mt-2 text-[13px] text-[#B3261E]">{w.sendFailed}</p> : null}

        <Everybody placeId={place.id} verdict={verdict} />

        {/* What the app shows after the film (phase923), at the card's foot (phase926). */}
        <PlaceExplore code={code} placeId={place.id} w={w} />
      </div>
    </article>
  );
}

const GIVEN = {
  like: { icon: <HeartIcon filled />, color: 'text-[#B3261E]' },
  maybe: { icon: <QuestionIcon />, color: 'text-[#0E4534]' },
  pass: { icon: <CrossIcon />, color: 'text-[#111]' },
} as const;

/**
 * Who liked this place, who may, who not, and what each wrote: nothing until
 * somebody else on the link has said something of it. The reader is counted
 * among them; their own note is in their own box above.
 */
function Everybody({ placeId, verdict }: { placeId: string; verdict: Verdict }) {
  const w = useContext(PageWords);
  const { others, name } = useContext(OnThisLink);
  const theirs = placeSaid(others, placeId);
  if (!theirs) return null;
  const mine = { placeId, answer: verdict, passReason: null, note: null };
  const all = placeSaid([{ name, answers: [mine] }, ...others], placeId) ?? theirs;
  return (
    <div className="mt-3 space-y-2 border-t border-[#E2E2E2] pt-3 text-[15px] leading-[1.4]">
      {(['like', 'maybe', 'pass'] as const).map((a) =>
        all[a].count > 0 ? (
          <p key={a} className="flex items-start gap-2.5">
            <span
              className={`flex shrink-0 items-center gap-1 font-bold tabular-nums [&>svg]:h-[18px] [&>svg]:w-[18px] ${GIVEN[a].color}`}
            >
              {GIVEN[a].icon}
              <span className="sr-only">{w[a]}</span>
              {all[a].count}
            </span>
            <span>{all[a].names.join(', ')}</span>
          </p>
        ) : null,
      )}
      {theirs.notes.map((n, i) => {
        const why = passReasonOf(n.reason);
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: two people may go by one name, and write the same
          <div key={i} className="rounded-lg bg-[#F2F2F2] px-3 py-2">
            <p className="text-[13px] text-[#5E5E5E]">
              <span className="font-bold text-[#111]">{n.name ?? w.someone}</span>
              {why ? ` · ${w.passReason[why]}` : null}
            </p>
            {n.note ? <p>{n.note}</p> : null}
          </div>
        );
      })}
    </div>
  );
}

function Figure({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-lg bg-[#F2F2F2] px-2.5 py-1.5">
      <p className="text-[15px] font-bold leading-tight">{value}</p>
      <p className="text-[11px] text-[#5E5E5E]">{label}</p>
    </div>
  );
}

/**
 * One of a community's three answers (phase908; owner: 「几个图标都不正常 like
 * not for us note 太小了」): a drawn icon over its word, in a button a thumb
 * finds — 56 px tall — instead of a text glyph on a 36 px row.
 */
function Choice({
  on,
  onClick,
  tone,
  icon,
  children,
}: {
  on: boolean;
  onClick: () => void;
  tone: 'like' | 'maybe' | 'pass' | 'note';
  icon: ReactNode;
  children: string;
}) {
  const active =
    tone === 'like'
      ? 'border-[#B3261E] bg-[#FCEDEC] text-[#B3261E]'
      : tone === 'maybe'
        ? 'border-[#0E4534] bg-[#E2EDE7] text-[#0E4534]'
        : tone === 'pass'
          ? 'border-[#111] bg-[#F2F2F2] text-[#111]'
          : 'border-[#0E4534] text-[#0E4534]';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1 rounded-2xl border-[1.5px] px-1 text-[14px] font-semibold ${on ? active : 'border-[#E2E2E2] text-[#111]'}`}
    >
      {icon}
      {children}
    </button>
  );
}

const ICON = 'h-[22px] w-[22px] shrink-0';

/** Red whether chosen or not (phase914; owner: 「preview的爱心是黑色的」). */
function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={`${ICON} text-[#B3261E]`} aria-hidden="true">
      <path
        d="M12 20.5s-7.5-4.4-9.3-9.2C1.4 7.9 3.6 4.5 7 4.5c2 0 3.6 1.1 5 2.9 1.4-1.8 3-2.9 5-2.9 3.4 0 5.6 3.4 4.3 6.8-1.8 4.8-9.3 9.2-9.3 9.2z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CrossIcon() {
  return (
    <svg viewBox="0 0 24 24" className={ICON} aria-hidden="true">
      <path
        d="M6 6l12 12M18 6L6 18"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function QuestionIcon() {
  return (
    <svg viewBox="0 0 24 24" className={ICON} aria-hidden="true">
      <path
        d="M8.6 9a3.5 3.5 0 1 1 5.2 3c-1 .6-1.8 1.3-1.8 2.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="12" cy="18.6" r="1.3" fill="currentColor" />
    </svg>
  );
}

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" className={ICON} aria-hidden="true">
      <path
        d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" aria-hidden="true">
      <path d="M8 5.5v13l11-6.5z" fill="currentColor" />
    </svg>
  );
}

function HomeRow({
  home,
  showBuilt,
  onOpen,
}: {
  home: PickPageHome;
  /** On a buyer's own page the year a home was built is part of the answer (phase1063). */
  showBuilt: boolean;
  onOpen: () => void;
}) {
  const w = useContext(PageWords);
  const specs = [
    home.beds ? w.beds(home.beds) : null,
    home.baths ? w.baths(home.baths) : null,
    home.sqft ? w.sqft(home.sqft.toLocaleString('en-US')) : null,
    showBuilt && home.built ? w.built(home.built) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const number = fmlsNumberLabel(home.mls);
  const body = (
    <>
      <span
        className="h-[78px] w-[104px] shrink-0 rounded-lg bg-[#E5E5E5] bg-cover bg-center"
        style={home.photo ? { backgroundImage: `url(${home.photo})` } : undefined}
      />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[16px] font-bold">
            {home.price ? money(home.price) : w.priceOnRequest}
          </span>
          {home.isNew ? (
            <span
              className="rounded px-1.5 text-[11px] font-bold text-white"
              style={{ background: GREEN }}
            >
              {w.isNew}
            </span>
          ) : null}
          {home.fresh ? (
            <span
              className="rounded border px-1.5 text-[11px] font-bold"
              style={{ borderColor: GREEN, color: GREEN }}
            >
              {home.fresh === 'new' ? w.newBuild : w.updated}
            </span>
          ) : null}
          {home.tags.map((tag) => (
            <span
              key={tag}
              className="rounded border px-1.5 text-[11px] font-bold"
              style={{ borderColor: GREEN, color: GREEN }}
            >
              {tag}
            </span>
          ))}
        </span>
        {specs ? <span className="block text-[13px] text-[#5E5E5E]">{specs}</span> : null}
        {home.address ? (
          <span className="block truncate text-[13px] text-[#5E5E5E]">{home.address}</span>
        ) : null}
        <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-[#737373]">
          {number ? (
            <>
              <FmlsLogo height={12} />
              <span>{number}</span>
            </>
          ) : null}
          {home.office ? <span>· Listing courtesy of {home.office}</span> : null}
        </span>
      </span>
    </>
  );
  return home.path ? (
    <a
      href={home.path}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onOpen}
      className="flex gap-3 border-b border-[#E2E2E2] py-2.5 last:border-0"
    >
      {body}
    </a>
  ) : (
    <div className="flex gap-3 border-b border-[#E2E2E2] py-2.5 last:border-0">{body}</div>
  );
}

/**
 * The foot of the page (phase1063): their answers counted, and one
 * button that tells the agent they are done. The answers were saved as they
 * were given; the button is the moment the agent hears of them.
 */
function SendAnswers({
  agentFirst,
  verdicts,
  unsent,
  sentBefore,
  name,
  asksName,
  onNotMe,
  onSend,
  after,
}: {
  agentFirst: string;
  verdicts: Verdict[];
  /** An answer has been given since the last send (or nothing was ever sent). */
  unsent: boolean;
  /** The answers were sent on an earlier visit: what is unsent now is a change. */
  sentBefore: boolean;
  /** Who the answers are from, as the agent knows them; null until they have said. */
  name: string | null;
  /** A link for anyone: their name goes with the shortlist, or the agent cannot tell whose it is. */
  asksName: boolean;
  /** Somebody else is holding the phone; null where the page asks that itself. */
  onNotMe: (() => void) | null;
  /** Null when it has to be asked first who they are; 'off' where messages are, between the two. */
  onSend: (name: string | null) => Promise<boolean | 'off' | null>;
  /** Under "Sent": an account for the list, and where the agent's answer will be. */
  after: ReactNode;
}) {
  const w = useContext(PageWords);
  const [state, setState] = useState<'idle' | 'sending' | 'failed' | 'off'>('idle');
  const [sentHere, setSentHere] = useState(false);
  const [typed, setTyped] = useState('');
  const needsName = asksName && !sentHere;
  const count = (v: Verdict) => verdicts.filter((x) => x === v).length;
  const answered = verdicts.filter((v) => v !== null).length;
  const stale = unsent && (sentBefore || sentHere);
  const submit = async () => {
    setState('sending');
    const ok = await onSend(needsName ? typed.trim() : null);
    if (ok === true) setSentHere(true);
    setState(ok === false ? 'failed' : ok === 'off' ? 'off' : 'idle');
  };
  const from = name ?? (sentHere && typed.trim() ? typed.trim() : null);
  return (
    <section className="mt-8 rounded-2xl border border-[#E2E2E2] p-4">
      <h2 className="text-[18px] font-bold">{w.shortlist}</h2>
      <p className="mt-1 text-[14px] text-[#5E5E5E]">
        {answered === 0
          ? w.shortlistEmpty(agentFirst)
          : w.shortlistCount(count('like'), count('maybe'), count('pass'))}
      </p>
      {from && onNotMe ? (
        <p className="mt-1 text-[13px] text-[#5E5E5E]">
          {w.answeringAs(from)}{' '}
          <button
            type="button"
            onClick={onNotMe}
            className="font-semibold underline underline-offset-2"
            style={{ color: GREEN }}
          >
            {w.notYou}
          </button>
        </p>
      ) : null}
      {needsName && answered > 0 ? (
        <input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder={w.nameFor(agentFirst)}
          aria-label={w.nameFor(agentFirst)}
          autoComplete="name"
          maxLength={80}
          className="mt-3 w-full rounded-xl bg-[#F2F2F2] px-3 py-2.5 text-[16px] outline-none"
        />
      ) : null}
      {!unsent ? (
        <p
          className="mt-3 rounded-xl bg-[#E2EDE7] py-3 text-center text-[15px] font-semibold"
          style={{ color: GREEN }}
        >
          {w.sentTo(agentFirst)}
        </p>
      ) : (
        <button
          type="button"
          onClick={submit}
          disabled={answered === 0 || state === 'sending' || (needsName && !typed.trim())}
          className="mt-3 w-full rounded-xl py-3 text-[16px] font-semibold text-white disabled:opacity-40"
          style={{ background: GREEN }}
        >
          {stale ? w.sendChanges(agentFirst) : w.send(agentFirst)}
        </button>
      )}
      {state === 'failed' || state === 'off' ? (
        <p className="mt-2 text-[13px] text-[#B3261E]">
          {state === 'off' ? w.messagesOff : w.sendFailed}
        </p>
      ) : null}
      {!unsent ? after : null}
    </section>
  );
}

function Follow({
  code,
  count,
  agentFirst,
  said,
}: {
  code: string;
  count: number;
  agentFirst: string;
  /** The homes told of: those that fit more than a budget (phase1063, phase1127), in it, or all. */
  said: HomesSaid;
}) {
  const w = useContext(PageWords);
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'failed'>('idle');
  const send = usePost(code);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState('sending');
    setState((await send('follow', { email, website })) ? 'done' : 'failed');
  };
  return (
    <section className="mt-8 rounded-2xl border border-[#E2E2E2] p-4">
      <h2 className="text-[18px] font-bold">{w.follow(count)}</h2>
      {state === 'done' ? (
        <>
          <p className="mt-1 text-[14px] text-[#5E5E5E]">
            {said === 'fit' ? w.followDone : said === 'any' ? w.followDoneAny : w.followDoneBudget}
          </p>
        </>
      ) : (
        <form onSubmit={submit}>
          <p className="mt-1 text-[14px] text-[#5E5E5E]">
            {said === 'fit'
              ? w.followLine(agentFirst)
              : said === 'any'
                ? w.followLineAny(agentFirst)
                : w.followLineBudget(agentFirst)}
          </p>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={w.yourEmail}
            autoComplete="email"
            className="mt-3 w-full rounded-xl bg-[#F2F2F2] px-3 py-2.5 text-[16px] outline-none"
          />
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            className="hidden"
          />
          <button
            type="submit"
            disabled={state === 'sending'}
            className="mt-2 w-full rounded-xl py-3 text-[16px] font-semibold text-white disabled:opacity-60"
            style={{ background: GREEN }}
          >
            {w.followButton}
          </button>
          {state === 'failed' ? (
            <p className="mt-2 text-[13px] text-[#B3261E]">{w.sendFailed}</p>
          ) : null}
        </form>
      )}
    </section>
  );
}
