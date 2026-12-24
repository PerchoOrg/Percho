import { AppLink, AppNote } from '../_components/AppLink';
import { AppQr } from '../_components/AppQr';
import { Faq } from '../_components/Faq';
import { TourFrame } from '../_components/TourFrame';
import { siteMetadata } from '../_components/metadata';

/** Per request, as `/` is: the link card's picture comes from `fetchSiteData`, which a prerender cannot read. */
export const dynamic = 'force-dynamic';

export const generateMetadata = () =>
  siteMetadata({
    title: 'Percho for agents',
    description: 'Tours of the neighborhoods you sell, ready to send.',
    path: '/agents',
  });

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

/**
 * The three places on the example list, each with its card's own figures and
 * the first two of its facts either way (production, 2026-12-24; all three in
 * the list's $750K – $1.5M). The homes counts and the answers are made up, as
 * Emily's clients are.
 */
const PICKED = [
  {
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
    good: ['Private 200-acre lake', 'Gated boat launch'],
    watch: ['Pool, tennis and marina cost extra', 'Some homes have two HOA bills'],
    homes: 4,
    answer: 'like',
  },
  {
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
    good: ['250-acre Tom Fazio golf course', 'Gated section by Glenover Pond'],
    watch: ['Country club dues are extra', 'Club can veto changes in the North'],
    homes: 2,
    answer: null,
  },
  {
    name: 'Vickery',
    place: 'Cumming, GA',
    cover: 'c-vickery.jpg',
    why: null,
    figures: [
      ['$1M', 'median price'],
      ['2009', 'year built'],
      ['$125/mo', 'HOA fee'],
      ['Excellent', 'schools'],
    ],
    good: ['Walk or golf-cart to the village', 'Weekly markets on the green'],
    watch: ['Homes sit close together', 'HOA dues vary by section'],
    homes: 3,
    answer: 'pass',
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
 * The client's page of a Community Picks list (`/p/<code>`), drawn rather than
 * captured: the letter's head, then a card per place side by side (the page
 * stacks them; side by side shows it is a list at a glance). Emily's clients
 * are invented, as she is.
 */
function PicksPage() {
  return (
    <div className="pick-page" aria-hidden="true">
      <div className="pick-head">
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
        <b className="pick-title">Lily &amp; Tom, 3 neighborhoods I&apos;d love to show you</b>
        <p className="pick-crit">Houses · $750K – $1.5M</p>
      </div>
      <div className="pick-cards">
        {PICKED.map((c) => (
          <div key={c.name} className="pick-card">
            <div className="pick-cover">
              <img src={`${MEDIA}/${c.cover}`} alt="" />
              <span>▶ Explore this neighborhood</span>
            </div>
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
                  <b>Good to know</b>
                  {c.good.map((line) => (
                    <span key={line}>{line}</span>
                  ))}
                </div>
                <div className="off">
                  <b>Trade-off</b>
                  {c.watch.map((line) => (
                    <span key={line}>{line}</span>
                  ))}
                </div>
              </div>
              <p className="pick-homes">{c.homes} homes for sale in your budget ›</p>
              <div className="pick-say">
                <span className={c.answer === 'like' ? 'like' : ''}>♥ Like</span>
                <span className={c.answer === 'pass' ? 'pass' : ''}>✕ Not for us</span>
                <span>Note</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * `/agents` — the Agents tab (phase811). Everything an agent does is in the
 * iOS app (owner, 2026-11-28), so the page explains and sends them there; it
 * takes no sign-up of its own. Nothing here is priced or promised beyond what
 * the app does today. Since phase848 it is told in pictures (owner, 2026-12-09:
 * 「多用画面和视频来展示他们的benefit」): a Spotlight playing, a client's picks,
 * a conversation, the two ways to share, photos in → tour out, and where the
 * agent's name appears.
 */
export default function AgentsPage() {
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
            <div className="cta">
              <a className="btn" href="#picks">
                See Community Picks
              </a>
              <a className="btn line" href="#spotlight">
                See Spotlights
              </a>
            </div>
            <AppNote>Free on the App Store. Everything is done on your phone.</AppNote>
          </div>
          <figure className="spot-film">
            <TourFrame
              live
              tour={{
                name: 'Windward',
                place: "Alpharetta, GA · Emily Carter's Spotlight",
                videoUrl: `${MEDIA}/spotlight.mp4`,
                posterUrl: `${MEDIA}/spotlight.jpg`,
              }}
            />
            <figcaption>
              An example Neighborhood Spotlight. It ends on the agent&apos;s card.
            </figcaption>
          </figure>
        </div>
      </section>

      <section className="band picks-band" id="picks">
        <div className="wrap">
          <p className="eyebrow">Community Picks</p>
          <h2 className="mid">A short list for each client, in one link.</h2>
          <p className="sub">
            Pick the neighborhoods that fit what your client wants. They watch each tour, tell you
            what they think, and see the homes for sale in their budget.
          </p>
          <PicksPage />
          <ol className="pick-how">
            {PICKS_HOW.map((s) => (
              <li key={s.title}>
                <b>{s.title}</b>
                <span>{s.text}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="band picks-band" id="messages">
        <div className="wrap">
          <p className="eyebrow">Messages</p>
          <h2 className="mid">Every client, in one conversation.</h2>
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
          <h2 className="mid">One tour, sent two ways.</h2>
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
          <h2 className="mid">Your photos in. A narrated tour out.</h2>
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
          <h2 className="mid">Your name travels with the tour.</h2>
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
          <h2 className="mid">Start in a minute</h2>
          <ol className="steps">
            <li>
              <b>Get the app</b>
              <span>Percho, free on the App Store.</span>
            </li>
            <li>
              <b>Say you are an agent</b>
              <span>
                You, then Settings, then "Claim agent profile". Your name, brokerage, and a phone or
                email.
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
          <h2 className="mid">Questions</h2>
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
                a: 'Ask. Most tours are around Atlanta, and we have made them elsewhere when an agent asked.',
              },
            ]}
          />
        </div>
      </section>

      <section className="end">
        <div className="wrap">
          <h2>Send the neighborhood, not just the listing.</h2>
          <AppLink source="landing-agents-end" className="btn">
            Get the iPhone app
          </AppLink>
          <AppNote />
          <AppQr />
        </div>
      </section>
    </>
  );
}
