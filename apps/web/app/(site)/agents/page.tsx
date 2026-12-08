import { AppLink, AppNote } from '../_components/AppLink';
import { AppQr } from '../_components/AppQr';
import { Faq } from '../_components/Faq';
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
 * `/agents` — the Agents tab (phase811). Everything an agent does is in the
 * iOS app (owner, 2026-11-28), so the page explains and sends them there; it
 * takes no sign-up of its own. Nothing here is priced or promised beyond what
 * the app does today.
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
              <AppLink source="landing-agents" className="btn">
                Get the iPhone app
              </AppLink>
              <a className="btn line" href="#start">
                How to start
              </a>
            </div>
            <AppNote>Free on the App Store. Everything is done on your phone.</AppNote>
          </div>
          <figure className="shot">
            <img src="/site/shared-tour.jpg" alt="A shared Percho tour, open on a phone" />
            <figcaption>What your buyer opens when you send a tour.</figcaption>
          </figure>
        </div>
      </section>

      <section className="band grey">
        <div className="wrap">
          <h2 className="mid">What you can do with it</h2>
          <div className="cards">
            <div className="card lead">
              <span className="n">Share</span>
              <h3>Send any tour, as a link or a video.</h3>
              <p>
                The link opens the tour on any phone. The video goes on Instagram, Facebook or into
                a text. Both are free for every agent, and the link opens with "Shared by" and your
                name.
              </p>
            </div>
            <div className="card">
              <span className="n">Spotlight</span>
              <h3>Make your own Neighborhood Spotlight.</h3>
              <p>
                Pick photos and clips on your phone. Percho cuts the tour, narrates it and adds what
                is nearby. Your name and brokerage are on the video.
              </p>
            </div>
            <div className="card">
              <span className="n">Request</span>
              <h3>Ask for a neighborhood.</h3>
              <p>If one you work in is missing, request it in the app and we make its tour.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="band" id="spotlight">
        <div className="wrap spot">
          <div>
            <p className="eyebrow">Neighborhood Spotlight</p>
            <h2 className="mid">Your name on the neighborhood you know best.</h2>
            <p className="sub">
              A Spotlight is your own tour of a neighborhood, made from your photos and clips. This
              is where your name, face and voice appear on it.
            </p>
          </div>
          <dl>
            <div>
              <dt>On the neighborhood&apos;s card in the app</dt>
              <dd>
                Your name is a button on the card while your tour plays. A buyer taps it to call or
                email you.
              </dd>
            </div>
            <div>
              <dt>At the end of the tour</dt>
              <dd>
                The last thing a buyer sees is your card: your name, your brokerage and your photo.
              </dd>
            </div>
            <div>
              <dt>In your own voice, if you like</dt>
              <dd>
                Record a short sample in the app and the tour is narrated in your voice. Or keep
                Percho&apos;s narrator.
              </dd>
            </div>
            <div>
              <dt>Wherever you send it</dt>
              <dd>
                Your link plays your Spotlight and opens with your name. Where Percho has no tour of
                a neighborhood yet, yours is the one buyers see in the app.
              </dd>
            </div>
            <div>
              <dt>What stays Percho&apos;s</dt>
              <dd>
                Percho&apos;s own tours carry no agent&apos;s name and are the same for everyone.
                Your brand lives on your Spotlight, and only you can change it.
              </dd>
            </div>
          </dl>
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
                You, then your account, then "I'm an agent". Your name, brokerage, and a phone or
                email.
              </span>
            </li>
            <li>
              <b>Share, or make a Spotlight</b>
              <span>
                Open any neighborhood and tap share. Or tap New spotlight and pick your photos.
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
                a: 'Getting the app, sharing tours and making a Spotlight cost nothing today.',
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
