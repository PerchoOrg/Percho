'use client';

import { FilmMark } from '@/app/_components/FilmMark';
import { FmlsDisclosure } from '@/app/_components/FmlsDisclosure';
import { FmlsLogo } from '@/app/_components/FmlsListingTag';
/**
 * The page of an agent's Community Picks (phase888) — see `page.tsx`.
 *
 * Every answer the client gives is saved as it is given (a heart, a pass, a
 * note) and the page tells the agent's side what was looked at: the list
 * opened, a tour played, a home opened. Nothing waits on those calls; a
 * failed one leaves the page as the client left it.
 */
import { attachHls } from '@/app/_components/attach-hls';
import type { PickPage, PickPageHome, PickPagePlace } from '@/lib/picks/server';
import type { WatchCta } from '@/lib/share/app-links';
import { fmlsNumberLabel } from '@percho/shared/fmls';
import { type ReactNode, createContext, useContext, useEffect, useRef, useState } from 'react';
import { PlaceExplore } from './PlaceExplore';

type OpenPage = Extract<PickPage, { closed: false }>;
type Verdict = 'like' | 'pass' | null;

const GREEN = '#0E4534';

function post(code: string, path: string, body: unknown): Promise<boolean> {
  return fetch(`/api/picks/${code}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
    .then((r) => r.ok)
    .catch(() => false);
}

/**
 * The agent looking at their own list (`?preview=1`, phase911; owner: 「preview
 * as client」): the page as the client sees it, but nothing tapped is sent —
 * the list is not marked opened, no heart or note reaches the agent's side.
 */
const Previewing = createContext(false);

function usePost(code: string) {
  const previewing = useContext(Previewing);
  return (path: string, body: unknown): Promise<boolean> =>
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

export function PicksView({
  page,
  cta,
  preview,
}: {
  page: OpenPage;
  cta: WatchCta;
  preview: boolean;
}) {
  useEffect(() => {
    if (!preview) void post(page.code, 'seen', {});
  }, [page.code, preview]);

  const { agent } = page;
  const communities = page.places.filter((p) => p.kind === 'community').length;
  /**
   * Where each of the page's ways into the app goes (phase933; owner 「都做」 on
   * the download prompts): the app link counted by what was tapped and whose
   * list it was. WeChat keeps links in its own browser, so there it is the
   * page's own Open-in-Safari link.
   */
  const appLink = (what: string) =>
    cta.wechat ? cta.href : `/app?s=${`picks-${what}-${agent.slug}`.slice(0, 40)}`;
  return (
    <Previewing.Provider value={preview}>
      <main className="min-h-[100dvh] bg-white text-[#111]">
        {preview ? (
          <p
            className="bg-[#E2EDE7] px-4 py-2 text-center text-[13px] font-semibold"
            style={{ color: GREEN }}
          >
            Preview: the page {page.clientName} sees. Nothing you tap here is saved.
          </p>
        ) : null}
        <header className="sticky top-0 z-10 border-b border-[#E2E2E2] bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-[560px] items-center gap-3 px-4 py-2.5">
            <Face agent={agent} size={40} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold leading-tight">{agent.name}</p>
              {agent.brokerage ? (
                <p className="truncate text-[12px] text-[#5E5E5E]">{agent.brokerage}</p>
              ) : null}
            </div>
            {agent.phone ? (
              <>
                <Pill href={`sms:${agent.phone}`}>Text</Pill>
                <Pill href={`tel:${agent.phone}`}>Call</Pill>
              </>
            ) : (
              <Pill href={`mailto:${agent.email}`}>Email</Pill>
            )}
          </div>
        </header>

        <div className="mx-auto max-w-[560px] px-4 pb-16 pt-4">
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

          <div className="mt-5 space-y-5">
            {page.places.map((place) => (
              <PlaceCard
                key={place.id}
                code={page.code}
                place={place}
                agent={agent}
                appHref={appLink('more')}
                similarHref={appLink('similar')}
                mark={page.mark}
              />
            ))}
          </div>

          {/* Side by side is the app's (phase933): the natural next step after a few tours. */}
          {communities >= 2 ? (
            <a
              href={appLink('compare')}
              className="mt-6 block rounded-2xl border-[1.5px] px-4 py-3.5"
              style={{ borderColor: GREEN }}
            >
              <p className="text-[17px] font-bold" style={{ color: GREEN }}>
                Compare these {communities} communities side by side ›
              </p>
              <p className="mt-0.5 text-[14px] text-[#5E5E5E]">
                Prices, schools, commute and more in one table, in the Percho app.
              </p>
            </a>
          ) : null}

          {/* New homes are a community's; a list of cities alone has none to follow (phase916). */}
          {communities > 0 ? (
            <Follow
              code={page.code}
              count={communities}
              agentFirst={agent.name.split(' ')[0] ?? agent.name}
              cta={cta}
            />
          ) : null}

          <a
            href={cta.href}
            className="mt-3 block rounded-xl border-[1.5px] py-3 text-center text-[16px] font-semibold"
            style={{ borderColor: GREEN, color: GREEN }}
          >
            {cta.wechat ? cta.label : 'Open in the Percho app'}
          </a>
          <p className="mt-1.5 text-center text-[12px] text-[#737373]">{cta.note}</p>

          <FmlsDisclosure variant="results" className="mt-8" />
        </div>
      </main>
    </Previewing.Provider>
  );
}

/** The agent's picture, or their initials on the green's pale ground. */
function Face({ agent, size }: { agent: OpenPage['agent']; size: number }) {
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
  place,
  agent,
  appHref,
  similarHref,
  mark,
}: {
  code: string;
  place: PickPagePlace;
  agent: OpenPage['agent'];
  appHref: string;
  /** "Communities like this" is the app's (phase933). */
  similarHref: string;
  mark: boolean;
}) {
  const [playing, setPlaying] = useState(false);
  const [homesOpen, setHomesOpen] = useState(false);
  const [verdict, setVerdict] = useState<Verdict>(place.reaction.verdict);
  const [note, setNote] = useState(place.reaction.note ?? '');
  const [saved, setSaved] = useState(place.reaction.note ?? '');
  const [writing, setWriting] = useState(false);
  const send = usePost(code);

  const choose = (v: Exclude<Verdict, null>) => {
    const next = verdict === v ? null : v;
    setVerdict(next);
    void send('react', { communityId: place.id, verdict: next });
  };
  const saveNote = () => {
    const text = note.trim();
    setSaved(text);
    setWriting(false);
    void send('react', { communityId: place.id, note: text || null });
  };

  const homes = place.homesInBudget;
  const outside = place.homesAll - homes.length;
  const freshCount = homes.filter((h) => h.isNew).length;

  return (
    // The id is what a follower's email links to (phase950).
    <article
      id={place.slug}
      className="relative scroll-mt-4 overflow-hidden rounded-2xl border border-[#E2E2E2]"
    >
      {/* New homes here since the agent last sent (phase951; owner: 「右上角标记一个new」). */}
      {freshCount > 0 ? (
        <span
          className="pointer-events-none absolute top-3 right-3 z-10 rounded-md px-2 py-0.5 text-[13px] font-extrabold tracking-wide text-white"
          style={{ background: GREEN }}
        >
          NEW
        </span>
      ) : null}
      {playing && place.film ? (
        <div className="relative">
          <Film
            url={place.film.url}
            poster={place.film.poster}
            onStart={() => void send('seen', { communityId: place.id, watched: true })}
          />
          {mark ? <FilmMark /> : null}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => place.film && setPlaying(true)}
          className="relative block aspect-[4/3] w-full bg-[#ddd] bg-cover bg-center text-left"
          style={{ backgroundImage: `url(${place.cover})` }}
          aria-label={`Explore ${place.name}`}
        >
          {/* Owner: 「watch tour改成explore this neighborhood」. */}
          {place.film ? (
            <span className="absolute bottom-3 left-3 flex items-center gap-2 rounded-full bg-black/65 py-2 pr-4 pl-3 text-[15px] font-semibold text-white">
              <PlayIcon />
              {place.kind === 'city' ? 'Explore this city' : 'Explore this neighborhood'}
            </span>
          ) : null}
        </button>
      )}

      <div className="px-3.5 pb-3.5 pt-3">
        <h2 className="text-[19px] font-bold leading-tight">{place.name}</h2>
        <p className="text-[13px] text-[#5E5E5E]">{place.place}</p>
        {place.reason ? (
          <div className="mt-2 flex items-start gap-2 rounded-lg bg-[#F2F2F2] px-2.5 py-2">
            <Face agent={agent} size={22} />
            <p className="text-[14px] leading-[1.45]">“{place.reason}”</p>
          </div>
        ) : null}

        <div className="mt-2.5 flex gap-2">
          {place.price ? <Figure value={place.price} label="asking" /> : null}
          {place.facts.slice(0, 2).map((f) => {
            // "A+ schools", "6 min to I-85": the figure, then what it is.
            const m = /^(\S+(?: min)?)\s+(.*)$/.exec(f);
            return <Figure key={f} value={m?.[1] ?? f} label={m?.[2] ?? ''} />;
          })}
        </div>

        {/* A city (phase916) is its film, figures and answers; homes are its communities'. */}
        {/* The homes are a button of their own, first under the figures (phase926;
            owner: 「把 xx homes for sale in your budget 做成一个button 放在highlights
            / map / tool 上面」). */}
        {place.kind === 'city' ? null : homes.length > 0 ? (
          <button
            type="button"
            onClick={() => setHomesOpen((o) => !o)}
            aria-expanded={homesOpen}
            className="mt-3 flex min-h-[48px] w-full items-center justify-center rounded-xl border-[1.5px] text-[15px] font-semibold"
            style={{ color: GREEN, borderColor: GREEN }}
          >
            {/* How many, and how many of them are new (phase951). */}
            {freshCount > 0
              ? `${homes.length} for sale in your budget · ${freshCount} new`
              : `${homes.length} ${homes.length === 1 ? 'home' : 'homes'} for sale in your budget`}{' '}
            {homesOpen ? '▾' : '›'}
          </button>
        ) : (
          <p className="mt-3 text-[14px] text-[#5E5E5E]">
            No homes for sale in your budget right now
          </p>
        )}
        {homesOpen ? (
          <div className="mt-1">
            {homes.map((h) => (
              <HomeRow
                key={h.id}
                home={h}
                onOpen={() => void send('seen', { communityId: place.id, homeId: h.id })}
              />
            ))}
            {outside > 0 ? (
              <p className="pt-2 text-[13px] text-[#5E5E5E]">
                {outside} more for sale here outside your budget
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="mt-4 flex gap-2">
          <Choice
            on={verdict === 'like'}
            onClick={() => choose('like')}
            tone="like"
            icon={<HeartIcon filled={verdict === 'like'} />}
          >
            Like
          </Choice>
          <Choice
            on={verdict === 'pass'}
            onClick={() => choose('pass')}
            tone="pass"
            icon={<CrossIcon />}
          >
            Not for us
          </Choice>
          <Choice
            on={writing || saved !== ''}
            onClick={() => setWriting((w) => !w)}
            tone="note"
            icon={<PencilIcon />}
          >
            Note
          </Choice>
        </div>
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
              placeholder={`A note for your agent about ${place.name}`}
              className="w-full rounded-lg bg-[#F2F2F2] px-3 py-2 text-[16px] outline-none"
            />
            <button
              type="button"
              onClick={saveNote}
              className="mt-1.5 w-full rounded-xl py-2.5 text-[15px] font-semibold text-white"
              style={{ background: GREEN }}
            >
              Save note
            </button>
          </div>
        ) : null}

        {/* What the app shows after the film (phase923), at the card's foot (phase926). */}
        <PlaceExplore code={code} placeId={place.id} appHref={appHref} />
        {place.kind === 'community' ? (
          <a
            href={similarHref}
            className="mt-3 block text-center text-[14px] font-semibold"
            style={{ color: GREEN }}
          >
            Communities like {place.name}, in the Percho app ›
          </a>
        ) : null}
      </div>
    </article>
  );
}

function Figure({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex-1 rounded-lg bg-[#F2F2F2] px-2.5 py-1.5">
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
  tone: 'like' | 'pass' | 'note';
  icon: ReactNode;
  children: string;
}) {
  const active =
    tone === 'like'
      ? 'border-[#B3261E] bg-[#FCEDEC] text-[#B3261E]'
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

function HomeRow({ home, onOpen }: { home: PickPageHome; onOpen: () => void }) {
  const specs = [
    home.beds ? `${home.beds} bd` : null,
    home.baths ? `${home.baths} ba` : null,
    home.sqft ? `${home.sqft.toLocaleString('en-US')} sq ft` : null,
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
        <span className="flex items-center gap-2">
          <span className="text-[16px] font-bold">
            {home.price ? money(home.price) : 'Price on request'}
          </span>
          {home.isNew ? (
            <span
              className="rounded px-1.5 text-[11px] font-bold text-white"
              style={{ background: GREEN }}
            >
              NEW
            </span>
          ) : null}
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

/** The tour, played in the card where the cover was; the tap that opened it lets it play with sound. */
function Film({ url, poster, onStart }: { url: string; poster: string; onStart: () => void }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const started = useRef(false);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const teardown = attachHls(video, url, { hd: true });
    void video.play().catch(() => {});
    return teardown;
  }, [url]);
  return (
    // biome-ignore lint/a11y/useMediaCaption: the tours carry no caption track; the narration is the soundtrack.
    <video
      ref={ref}
      poster={poster}
      controls
      playsInline
      onPlay={() => {
        if (started.current) return;
        started.current = true;
        onStart();
      }}
      className="block aspect-[1080/1576] max-h-[85dvh] w-full bg-black object-cover"
    />
  );
}

function Follow({
  code,
  count,
  agentFirst,
  cta,
}: {
  code: string;
  count: number;
  agentFirst: string;
  cta: WatchCta;
}) {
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
      <h2 className="text-[18px] font-bold">
        Follow {count === 1 ? 'this community' : `these ${count} communities`}
      </h2>
      {state === 'done' ? (
        <>
          <p className="mt-1 text-[14px] text-[#5E5E5E]">
            Done. We’ll email you when a home lists in your budget here.
          </p>
          {/* Once they follow, the way to an account (phase910; owner: 「这里如果用户
              选择follow communities可以给注册页面」, then 「a」 — sign-up stays in
              the app, phase820). */}
          <div className="mt-4 rounded-xl bg-[#E2EDE7] p-4">
            <p className="text-[16px] font-bold" style={{ color: GREEN }}>
              Save these communities in the Percho app
            </p>
            <p className="mt-1 text-[14px] leading-[1.45] text-[#2F3B35]">
              Make an account to keep {agentFirst}’s picks, the tours and every home you like in one
              place, on your phone.
            </p>
            {/* The app finds the picks by this email (phase912). */}
            <p className="mt-2 text-[14px] leading-[1.45] text-[#2F3B35]">
              Sign up with <span className="font-semibold break-all">{email.trim()}</span> and
              they’ll be there.
            </p>
            <a
              href={cta.href}
              className="mt-3 block rounded-xl py-3 text-center text-[16px] font-semibold text-white"
              style={{ background: GREEN }}
            >
              {cta.wechat ? cta.label : 'Get the app and sign up'}
            </a>
            {cta.wechat ? (
              <p className="mt-1.5 text-center text-[12px] text-[#5E5E5E]">{cta.note}</p>
            ) : null}
          </div>
        </>
      ) : (
        <form onSubmit={submit}>
          <p className="mt-1 text-[14px] text-[#5E5E5E]">
            Get an email when a home lists in your budget. {agentFirst} still sends you picks too.
          </p>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Your email"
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
            Follow
          </button>
          {state === 'failed' ? (
            <p className="mt-2 text-[13px] text-[#B3261E]">
              That didn’t go through. Please try again.
            </p>
          ) : null}
        </form>
      )}
    </section>
  );
}
