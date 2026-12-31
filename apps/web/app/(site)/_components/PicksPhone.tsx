'use client';

import { attachHls } from '@/app/_components/attach-hls';
import { useEffect, useId, useRef, useState } from 'react';
import { SOUND_EVENT } from './TourFrame';

const MEDIA = '/site/agents';

/**
 * The three places on the example list, each with its card's own figures and
 * the first two of its facts under each head (production, 2026-12-24, the facts
 * 2026-12-30; all three in the list's $750K – $1.5M). The homes counts and the answers are made up, as
 * Emily's clients are.
 */
const PICKED = [
  {
    slug: 'windward',
    name: 'Windward',
    place: 'Alpharetta, GA',
    cover: 'p7.jpg',
    why: 'The lake is why people stay.',
    figures: [
      ['$900K', 'median price'],
      ['1996', 'year built'],
      ['$80/mo', 'HOA fee'],
      ['Top-rated', 'schools'],
    ],
    perks: ['Paddle and fish without a lakefront home', 'Some homes get lawn care and painting'],
    know: ['Golf, the club pool and tennis cost extra', 'No gas motors or boats over 24 feet'],
    headsUp: ['Some homes come with a second HOA bill', 'New buyers pay the HOA $2,472 in 2027'],
    homes: 4,
  },
  {
    slug: 'white-columns',
    name: 'White Columns',
    place: 'Milton, GA',
    cover: 'c-white-columns.jpg',
    why: null,
    figures: [
      ['$1.5M', 'median price'],
      ['1999', 'year built'],
      ['$125/mo', 'HOA fee'],
      ['Top-rated', 'schools'],
    ],
    perks: ['One section shares a private lake', 'One section has two ways in and out'],
    know: [
      'Golf and the pool take a club membership',
      'One section asks you to park off the street',
    ],
    headsUp: [
      'One section owns a dam that needs upgrades',
      'One section has no gate and just one exit',
    ],
    homes: 2,
  },
  {
    slug: 'vickery',
    name: 'Vickery',
    place: 'Cumming, GA',
    cover: 'c-vickery.jpg',
    why: null,
    figures: [
      ['$1.1M', 'median price'],
      ['2011', 'year built'],
      ['$125/mo', 'HOA fee'],
      ['Excellent', 'schools'],
    ],
    perks: ['Walk to dinner and the local brewpub', 'Explore 75 acres of parks and green space'],
    know: ['The HOA has a dam to look after', 'Only residents can rent HOA event spaces'],
    headsUp: ['Post Road is set to widen to four lanes'],
    homes: 3,
  },
] as const;

type Answer = 'like' | 'pass' | null;

/** A move of about half a screen, then a rest; at the end, back to the top. In milliseconds. */
const MOVE = 1100;
const REST = 1500;
/** How long after a visitor's own touch the page moves by itself again. */
const HANDS_OFF = 5000;

const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);

/**
 * Scrolls the phone's page by itself while it is in view, so a visitor sees
 * what is under the first place (owner, 2026-12-29: 「让这个手机截图自然滚动」).
 * A touch, a wheel or a tour playing stops it. Still for a visitor whose
 * device asks for less motion.
 */
function useSelfScroll() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const screen = ref.current;
    if (!screen || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    let restUntil = 0;
    let move: { from: number; to: number; began: number } | null = null;

    const step = (now: number) => {
      const film = screen.querySelector('video');
      const end = screen.scrollHeight - screen.clientHeight;
      if (film && !film.paused) {
        move = null;
        restUntil = now + REST;
      } else if (move) {
        const x = Math.min(1, (now - move.began) / MOVE);
        screen.scrollTop = move.from + (move.to - move.from) * ease(x);
        if (x === 1) {
          move = null;
          restUntil = now + REST;
        }
      } else if (now >= restUntil) {
        const from = screen.scrollTop;
        const to = from >= end - 4 ? 0 : Math.min(end, from + screen.clientHeight * 0.52);
        move = { from, to, began: now };
      }
      frame = requestAnimationFrame(step);
    };
    const handsOn = () => {
      move = null;
      restUntil = performance.now() + HANDS_OFF;
    };
    const touches = ['pointerdown', 'touchmove', 'wheel', 'keydown'] as const;
    for (const t of touches) screen.addEventListener(t, handsOn, { passive: true });

    const watch = new IntersectionObserver(
      ([seen]) => {
        cancelAnimationFrame(frame);
        if (!seen?.isIntersecting) return;
        move = null;
        restUntil = Math.max(restUntil, performance.now() + REST);
        frame = requestAnimationFrame(step);
      },
      { threshold: 0.35 },
    );
    watch.observe(screen);
    return () => {
      watch.disconnect();
      cancelAnimationFrame(frame);
      for (const t of touches) screen.removeEventListener(t, handsOn);
    };
  }, []);
  return ref;
}

/** A place's tour, played where its cover was, with sound; it quiets the page's other tours, and they it. */
function PhoneFilm({ url, poster }: { url: string; poster: string }) {
  const id = useId();
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const detach = attachHls(video, url);
    video.play().catch(() => {});
    window.dispatchEvent(new CustomEvent(SOUND_EVENT, { detail: id }));
    const onSound = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== id) video.pause();
    };
    window.addEventListener(SOUND_EVENT, onSound);
    return () => {
      window.removeEventListener(SOUND_EVENT, onSound);
      detach();
    };
  }, [id, url]);
  // biome-ignore lint/a11y/useMediaCaption: the tour's subtitles are in the picture
  return <video ref={ref} controls playsInline poster={poster} />;
}

/**
 * A Community Picks list as the client gets it: the agent's text, then the page
 * it opens (`/p/<code>`), top to bottom in a phone (owner, 2026-12-29: 「三个
 * 并排 不如那种一个页面上下 真实的网页分享感觉」). Drawn, not captured. `films` is each
 * place's tour by its slug; a place without one has no play button.
 */
export function PicksPhone({ films }: { films: Record<string, string> }) {
  const screen = useSelfScroll();
  const [playing, setPlaying] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, Answer>>({
    windward: 'like',
    vickery: 'pass',
  });
  const answer = (slug: string, a: Answer) =>
    setAnswers((was) => ({ ...was, [slug]: was[slug] === a ? null : a }));

  return (
    <figure className="pick-demo">
      <div className="pick-text" aria-hidden="true">
        <span className="pick-from">Emily Carter</span>
        <p className="pick-bubble">
          Hi Lily, here are the three neighborhoods I mentioned. Have a look with Tom tonight?
        </p>
        <div className="pick-link">
          <img src={`${MEDIA}/p7.jpg`} alt="" />
          <div>
            <b>Lily &amp; Tom, 3 neighborhoods I&apos;d love to show you</b>
            <span>percho.co</span>
          </div>
        </div>
      </div>
      <div className="pick-phone">
        <div className="pick-url" aria-hidden="true">
          <span>percho.co</span>
        </div>
        <div className="pick-screen" ref={screen}>
          <div className="pick-agent">
            <i>EC</i>
            <div>
              <b>Emily Carter</b>
              <span>Northside Realty</span>
            </div>
            <em>Text</em>
            <em>Call</em>
            <em>Email</em>
          </div>
          <div className="pick-head">
            <b className="pick-title">Lily &amp; Tom, 3 neighborhoods I&apos;d love to show you</b>
            <p className="pick-note">
              You asked for a quiet street, good schools and a short drive to Alpharetta. These
              three are where I would start. Tell me what you think of each and I will line up homes
              for Saturday.
              <br />
              Emily
            </p>
            <p className="pick-crit">Houses · $750K – $1.5M</p>
          </div>
          {PICKED.map((c) => {
            const film = films[c.slug];
            const cover = `${MEDIA}/${c.cover}`;
            return (
              <div key={c.slug} className="pick-card">
                {film && playing === c.slug ? (
                  <PhoneFilm url={film} poster={cover} />
                ) : (
                  <button
                    type="button"
                    className="pick-cover"
                    disabled={!film}
                    onClick={() => setPlaying(c.slug)}
                    aria-label={`Play the ${c.name} tour`}
                  >
                    <img src={cover} alt="" />
                    {film ? <span>▶ Explore this neighborhood</span> : null}
                  </button>
                )}
                <div className="pick-in">
                  <b>{c.name}</b>
                  <span className="pick-place">{c.place}</span>
                  {c.why ? (
                    <p className="pick-why">
                      <i>EC</i>“{c.why}”
                    </p>
                  ) : null}
                  <div className="pick-figs">
                    {c.figures.map(([v, l]) => (
                      <span key={l}>
                        <b>{v}</b>
                        {l}
                      </span>
                    ))}
                  </div>
                  <div className="pick-facts">
                    <div>
                      <b>Perks</b>
                      {c.perks.map((line) => (
                        <span key={line}>{line}</span>
                      ))}
                    </div>
                    <div className="know">
                      <b>Good to know</b>
                      {c.know.map((line) => (
                        <span key={line}>{line}</span>
                      ))}
                    </div>
                    <div className="up">
                      <b>Heads up</b>
                      {c.headsUp.map((line) => (
                        <span key={line}>{line}</span>
                      ))}
                    </div>
                  </div>
                  <p className="pick-homes">{c.homes} homes for sale in your budget ›</p>
                  <div className="pick-say">
                    <button
                      type="button"
                      className={answers[c.slug] === 'like' ? 'like' : ''}
                      aria-pressed={answers[c.slug] === 'like'}
                      onClick={() => answer(c.slug, 'like')}
                    >
                      ♥ Like
                    </button>
                    <button
                      type="button"
                      className={answers[c.slug] === 'pass' ? 'pass' : ''}
                      aria-pressed={answers[c.slug] === 'pass'}
                      onClick={() => answer(c.slug, 'pass')}
                    >
                      ✕ Not for us
                    </button>
                    <span>Note</span>
                  </div>
                </div>
              </div>
            );
          })}
          <p className="pick-fine">
            An example: Emily Carter, her clients and the counts of homes are made up.
          </p>
        </div>
      </div>
      <figcaption>What your client opens: one page, every place on it.</figcaption>
    </figure>
  );
}
