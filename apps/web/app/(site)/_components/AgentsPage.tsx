import { MAP_SIZE } from '@/lib/site/coverage-map';
import { fetchSiteData } from '@/lib/site/data';
import { atLeast, fetchSiteFigures } from '@/lib/site/figures';
import { linkSourceSchema } from '@/lib/zod/link-source';
import { headers } from 'next/headers';
import { AgentSignup } from './AgentSignup';
import { AppLink, AppNote } from './AppLink';
import { AppQr } from './AppQr';
import { Faq } from './Faq';
import { PicksPhone } from './PicksPhone';
import { TourFrame } from './TourFrame';

/**
 * An example Spotlight, made up for this page (phase869; owner 2026-12-09: 「agents的那个例子有点丑
 * 换一个好看的 哪怕是自己编的」, option A of `/demos/agents-example-v1`): Emily Carter and
 * Northside Realty are invented, her face is generated, the phone is a 555 number. The
 * pictures are Percho's own Windward tour; the end card, closing page and mark are drawn
 * by the product's own code.
 */
const MEDIA = '/site/agents';

/** The finished Spotlight in three parts, by frame (`f1`–`f7`). */
const STRIP = [
  { label: 'Your shots', look: 'mine', frames: [1, 2, 3] },
  { label: "What's nearby, added by Percho", look: '', frames: [4, 5, 6] },
  { label: 'Your card', look: 'tail', frames: [7] },
] as const;

/** The drawn voice sample's bars, in percent of their height (each differs: it is the key). */
const WAVE = [22, 48, 74, 40, 92, 60, 30, 82, 52, 68, 26, 58, 86, 44, 20];

/** Community Picks (phase888 on) as the agent does it and the client answers it. */
const PICKS_HOW = [
  {
    title: 'Choose the client, then the places',
    text: 'Search or filter as a buyer would: by city, the drive to work, price or kind of home, in a list or on a map. Or start from picks you saved. Up to five neighborhoods and cities.',
  },
  {
    title: 'Say why, in your words',
    text: 'Percho drafts the title and a short letter signed by you, in the language your client reads. Add a line under any neighborhood.',
  },
  {
    title: 'They answer on the page',
    text: 'Each tour plays right there, with the facts of the place under it. They tap Like or Not for us, or leave you a note. No app needed.',
  },
  {
    title: 'You see what they did',
    text: 'Each list shows if it was opened and what they liked. When a new home in their budget comes on, Percho tells you first, and you send it.',
  },
] as const;

/** What the Agent tab's conversations do (phase1137 on), beside one of them. */
const TALK = [
  {
    title: 'They write back',
    text: 'A client with the app answers in the conversation and is notified when you write. One without it still gets your link, and what you wrote waits for them.',
  },
  {
    title: 'Send more from the ＋',
    text: 'Another neighborhood, a home for sale, photos or a video, from the ＋ beside the message.',
  },
  {
    title: 'Buyers find you',
    text: 'A buyer watching your Spotlight taps your name and writes to you. They pick a ready question in their own language, and you read it in English.',
  },
] as const;

/**
 * The Agents tab (phase811): `/`, where percho.co lands, and `/agents`.
 * Everything an agent does is in the iOS app (owner, 2026-11-28), so the page
 * explains and sends them there. Whoever is not ready, or has an Android
 * phone, can leave an address. Nothing here is priced or promised beyond what
 * the app does today, and no one area is named as the only one (owner,
 * 2026-12-29: 「不要写只局限某一个地方」). Since phase848 it is told in pictures (owner, 2026-12-09:
 * 「多用画面和视频来展示他们的benefit」): a Spotlight playing, a client's picks,
 * a conversation, the two ways to share, photos in → tour out, and where the
 * agent's name appears. What Percho covers is a map and its counts, read
 * (phase1623): 「地图和数字都需要」.
 */
export async function AgentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ s }, asked, site, figures] = await Promise.all([
    searchParams,
    headers(),
    fetchSiteData(),
    fetchSiteFigures(),
  ]);
  // The link that brought them, for the code; the buttons read it themselves (`channel.ts`).
  const source = linkSourceSchema.safeParse(s).data;
  const android = /android/i.test(asked.get('user-agent') ?? '');
  const films = Object.fromEntries(site.tours.map((t) => [t.slug, t.videoUrl]));

  return (
    <>
      <section className="hero">
        <div className="wrap">
          <div>
            <p className="eyebrow">For agents</p>
            <h1 className="pro">The neighborhoods you sell, ready to send.</h1>
            <p className="lede">
              Buyers ask about the neighborhood before they ask about the house. Send them the tour,
              with your name on it.
            </p>
            {android ? <AgentSignup wants="android" /> : null}
            <div className="cta">
              {android ? null : (
                <AppLink source="landing-agents-hero" className="btn">
                  Get the iPhone app
                </AppLink>
              )}
              <a className="btn line" href="#picks">
                See how it works
              </a>
            </div>
            {android ? null : (
              <>
                <AppNote>Free on the App Store. Everything is done on your phone.</AppNote>
                <AppQr source={source} />
              </>
            )}
          </div>
          <figure className="spot-film">
            <TourFrame
              live
              tour={{
                name: 'Windward',
                place: 'Alpharetta, GA',
                videoUrl: `${MEDIA}/spotlight.mp4`,
                posterUrl: `${MEDIA}/spotlight.jpg`,
                face: { url: `${MEDIA}/emily.jpg`, name: 'Emily Carter', until: 19.5 },
              }}
            />
            <figcaption>Emily Carter&apos;s Spotlight</figcaption>
          </figure>
        </div>
      </section>

      <section className="band grey reach" id="proof">
        <div className="wrap">
          <div className="reach-head">
            <h2>
              Find the <br />
              neighborhoods you sell.
            </h2>
            {figures ? (
              <p className="sub">Greater Atlanta, with a dot for every neighborhood.</p>
            ) : null}
          </div>
          {figures ? (
            <img
              className="reach-map"
              loading="lazy"
              src={figures.mapUrl}
              width={MAP_SIZE.width}
              height={MAP_SIZE.height}
              alt="Greater Atlanta with a dot for every neighborhood in Percho, orange where there is a video tour"
            />
          ) : null}
          <div className="reach-say">
            {figures ? (
              <>
                <p className="reach-lead">
                  <b>{atLeast(figures.neighborhoods)}</b>
                  neighborhoods, each with its own page
                </p>
                <ul className="reach-key">
                  <li className="tour">
                    <b>{atLeast(figures.tours)}</b> neighborhoods and cities have a narrated video
                    tour
                  </li>
                  <li>The rest have a photo card. Ask us for the tour, or make it yourself</li>
                </ul>
                <div className="reach-more">
                  <p>
                    <b>{atLeast(figures.facts)}</b>
                    facts: perks, good to know, and heads up
                  </p>
                  <p>
                    <b>{atLeast(figures.homes)}</b>
                    homes for sale, refreshed every 6 hours
                  </p>
                </div>
                <p>
                  Plus <b>{atLeast(figures.cities, 50)}</b> cities, and{' '}
                  <b>{atLeast(figures.areas)}</b> metro areas across the country.
                </p>
              </>
            ) : null}
            <p className="missing">
              Don&apos;t see a neighborhood you sell? <a href="#updates">Tell us where</a>.
            </p>
          </div>
        </div>
      </section>

      <section className="band" id="picks">
        <div className="wrap">
          <p className="eyebrow">Community Picks</p>
          <h2>A short list for each client, in one link.</h2>
          <p className="sub">
            Pick the neighborhoods that fit what your client wants. They watch each tour, tell you
            what they think, and see the homes for sale in their budget.
          </p>
          <div className="pick-split">
            <PicksPhone films={films} />
            <div>
              <ol className="pick-how">
                {PICKS_HOW.map((how) => (
                  <li key={how.title}>
                    <b>{how.title}</b>
                    <span>{how.text}</span>
                  </li>
                ))}
              </ol>
              {android ? null : (
                <div className="pick-get">
                  <AppLink source="landing-agents-picks" className="btn">
                    Get the iPhone app
                  </AppLink>
                  <AppNote />
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="band grey">
        <div className="wrap">
          <figure className="quote">
            <blockquote>
              “I used to send buyers a list of addresses. Now I send the neighborhoods first. They
              watch the tours, tap Like or Not for us, and we only tour homes in places they already
              love. It saves us both a weekend.”
            </blockquote>
            <figcaption>
              <i>VZ</i>
              <span>
                <b>Vivian Zhang</b>
                Keller Williams North Atlanta
              </span>
            </figcaption>
          </figure>
        </div>
      </section>

      <section className="band" id="messages">
        <div className="wrap">
          <p className="eyebrow">Messages</p>
          <h2>Every client, in one conversation.</h2>
          <p className="sub">
            The picks you sent, what they liked and what you both wrote, together on the Agent tab.
          </p>
          <div className="convo">
            <img
              loading="lazy"
              src={`${MEDIA}/app-messages.jpg`}
              alt="A conversation with a client in the Percho app: the picks sent, then the messages"
            />
            <div className="convo-points">
              {TALK.map((t) => (
                <div key={t.title}>
                  <b>{t.title}</b>
                  <span>{t.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="band grey" id="share">
        <div className="wrap">
          <p className="eyebrow">Share</p>
          <h2>One tour, sent two ways.</h2>
          <p className="sub">Tap share on any neighborhood in the app and pick one.</p>
          <div className="ways">
            <div className="way">
              <span className="chip">Send link</span>
              <div className="stage link">
                <div className="bubble" aria-hidden="true">
                  <div className="txt">Here&apos;s the neighborhood I mentioned</div>
                  <div className="preview">
                    <img src={`${MEDIA}/spotlight.jpg`} alt="" />
                    <div>
                      <b>Windward</b>
                      <span>percho.co</span>
                    </div>
                  </div>
                </div>
                <img
                  className="phone"
                  src={`${MEDIA}/shared-page.jpg`}
                  alt="A shared tour open on a phone, with the agent's name and a Contact button"
                />
              </div>
              <h3>It opens on any phone, with your name on it.</h3>
              <p>No app needed to watch. The tour plays in the page, and your name is under it.</p>
            </div>
            <div className="way">
              <span className="chip">Download video</span>
              <div className="stage">
                <TourFrame
                  live
                  tour={{
                    name: 'Windward',
                    place: 'The video file',
                    videoUrl: `${MEDIA}/reel.mp4`,
                    posterUrl: `${MEDIA}/reel.jpg`,
                  }}
                />
              </div>
              <h3>Post it where your buyers scroll.</h3>
              <p>
                The tour as a video file, ready to post. It ends on a page with a code that opens
                Percho.
              </p>
              <ul className="where">
                {['Instagram Reels', 'Facebook', 'Rednote', 'WeChat', 'A text'].map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="band" id="spotlight">
        <div className="wrap">
          <p className="eyebrow">Neighborhood Spotlight</p>
          <h2>Your photos in. A narrated tour out.</h2>
          <p className="sub">
            Pick photos and clips of a neighborhood you know. Percho makes the tour: it cuts it,
            narrates it and adds what is nearby.
          </p>
          <div className="flow">
            <div className="picker" aria-hidden="true">
              <div className="picker-top">
                New spotlight <span>8 selected</span>
              </div>
              <div className="picker-grid">
                {[1, 3, 5, 2, 6, 4, 8, 7].map((n) => (
                  <img key={n} src={`${MEDIA}/p${n}.jpg`} alt="" />
                ))}
              </div>
              <div className="picker-go">Make spotlight</div>
              <p className="picker-fine">Where they were taken tells Percho the neighborhood.</p>
            </div>
            <svg className="flow-to" width="40" height="24" viewBox="0 0 40 24" aria-hidden="true">
              <path d="M3 12h32M27 4l8 8-8 8" />
            </svg>
            <div className="strip">
              {STRIP.map((g) => (
                <div key={g.label} className={`strip-grp ${g.look}`}>
                  <span className="strip-lab">{g.label}</span>
                  <div className="strip-shots">
                    {g.frames.map((n) => (
                      <img key={n} src={`${MEDIA}/f${n}.jpg`} alt="" />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="made">
            <div>
              <b>No editing</b>
              <span>You choose the photos. Percho puts them in order and writes the words.</span>
            </div>
            <div>
              <b>More than your photos</b>
              <span>The square, the parks and the shops around it, narrated with yours.</span>
            </div>
            <div>
              <b>Yours alone</b>
              <span>Your name is on it, and only you can change it.</span>
            </div>
          </div>
        </div>
      </section>

      <section className="band grey" id="name">
        <div className="wrap">
          <p className="eyebrow">Your brand</p>
          <h2>Your name travels with the tour.</h2>
          <p className="sub">
            Wherever a Spotlight is watched, the buyer knows whose it is and how to reach you.
          </p>
          <div className="names">
            <div>
              <div className="pic">
                <img src={`${MEDIA}/portrait.jpg`} alt="An agent's face in the corner of a tour" />
                <span className="ask">Ask Emily</span>
                <div className="ask-sheet" aria-hidden="true">
                  <b>Emily Carter · Northside Realty</b>
                  <em>Can you show me around in person?</em>
                  <div>
                    <span>Message</span>
                    <span>Call</span>
                    <span>Email</span>
                  </div>
                </div>
              </div>
              <h3>On the card in the app</h3>
              <p>
                Your name, or your face, sits on the tour. A buyer taps it to message, call or email
                you.
              </p>
            </div>
            <div>
              <div className="pic">
                <img src={`${MEDIA}/end-card.jpg`} alt="The end of a tour: the agent's card" />
              </div>
              <h3>At the end of the tour</h3>
              <p>The last thing a buyer sees is you: your photo, your name, your brokerage.</p>
            </div>
            <div>
              <div className="pic">
                <img
                  src={`${MEDIA}/closing.jpg`}
                  alt="The last page of the video file, with the agent's card and a code"
                />
              </div>
              <h3>On the video you post</h3>
              <p>It ends on your card, with a code that opens Percho.</p>
            </div>
            <div>
              <div className="pic voice" aria-hidden="true">
                <div className="wave">
                  {WAVE.map((h) => (
                    <i key={h} style={{ height: `${h}%` }} />
                  ))}
                </div>
                <div className="voice-seg">
                  <span>Percho</span>
                  <span className="on">Mine</span>
                </div>
                <small>Narration</small>
              </div>
              <h3>In your own voice</h3>
              <p>
                Record a short sample in the app and the tour is narrated in your voice. Or keep
                Percho&apos;s.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="band" id="start">
        <div className="wrap">
          <h2>Start in a minute</h2>
          <ol className="steps">
            <li>
              <b>Get the app</b>
              <span>Percho, free on the App Store.</span>
            </li>
            <li>
              <b>Say you are an agent</b>
              <span>
                Open You and tap "I'm a real estate agent". Then your name, brokerage, and a phone
                or email.
              </span>
            </li>
            <li>
              <b>Send picks, share, or make a Spotlight</b>
              <span>
                On the Agent tab, tap ＋ for new Community Picks or a new Spotlight. Or open any
                neighborhood and tap share.
              </span>
            </li>
          </ol>
        </div>
      </section>

      <section className="band grey">
        <div className="wrap qa">
          <h2>Questions</h2>
          <Faq
            items={[
              {
                q: 'What does it cost?',
                a: 'Getting the app, sending Community Picks, sharing tours and making a Spotlight cost nothing today.',
              },
              {
                q: 'Does my client need the app for Community Picks?',
                a: 'No. The link opens as a page on any phone, where the tours play and they answer. If they sign up for Percho with the email they gave on that page, the picks are in their app too.',
              },
              {
                q: 'Can my client read the picks in their own language?',
                a: "Yes. Choose English, Chinese, Korean, Spanish or Vietnamese when you send. The letter is drafted in it, and the page and the tours' subtitles follow. What you write yourself stays as you wrote it.",
              },
              {
                q: 'Is my name on what I share?',
                a: 'Yes. A tour you share opens with "Shared by", your name and your brokerage. Your own Spotlight carries your name on the video itself.',
              },
              {
                q: "Can I change Percho's tour of a neighborhood?",
                a: "No. Percho's tours are the same for everyone. A Spotlight is your own version of the neighborhood, made from your photos.",
              },
              {
                q: 'What do I need to make a Spotlight?',
                a: 'Photos or clips you took or have the right to use. MLS listing photos are not allowed. Percho adds the narration and the places nearby.',
              },
              {
                q: 'What if my area is not on Percho?',
                a: (
                  <>
                    <a href="#updates">Tell us where</a>. We add neighborhoods and cities all the
                    time, and have made tours where an agent asked for them.
                  </>
                ),
              },
            ]}
          />
        </div>
      </section>

      <section className="end">
        <div className="wrap">
          <h2>Send the neighborhood, not just the listing.</h2>
          {android ? null : (
            <>
              <AppLink source="landing-agents-end" className="btn">
                Get the iPhone app
              </AppLink>
              <AppNote />
              <AppQr source={source} />
            </>
          )}
          <div className="later" id="updates">
            <AgentSignup wants={android ? 'android' : 'updates'} askPlace />
          </div>
        </div>
      </section>
    </>
  );
}
