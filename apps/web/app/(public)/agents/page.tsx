import { BUYER_HOME } from '@/lib/listings/listings-on-web';
import { APP_STORE_URL } from '@/lib/share/app-links';
import { Flag, Phone, Video } from 'lucide-react';
import type { Metadata } from 'next';
import { WaitlistForm } from './_components/WaitlistForm';

export const metadata: Metadata = {
  title: 'Percho for Agents — Neighborhood Spotlight',
  description:
    'Ten photos of a neighborhood you know become a one-minute narrated film with your name on it, and a link to send to clients. Free during the Atlanta beta.',
};

/** A film Percho made itself — what an agent is shown before they make their own. */
const SAMPLE_FILM = '/watch/c/windward';

/**
 * /agents — what an agent lands on from a QR code at an office meeting.
 *
 * Built for the KW Atlanta meetup (2026-07) as a waitlist for listing
 * uploads; rewritten in phase491 for Neighborhood Spotlight, which is made
 * in the iOS app — so the page's job is the App Store button, the four
 * steps as the app words them, and a form for agents the app cannot serve
 * yet. `?src=` names the meeting the QR code was printed for and is kept
 * with the sign-up.
 */
export default async function AgentsLandingPage({
  searchParams,
}: {
  searchParams: Promise<{ src?: string }>;
}) {
  const { src } = await searchParams;
  return (
    <div className="min-h-dvh bg-bg text-ink">
      {/* Hero */}
      <section className="mx-auto max-w-3xl px-5 pt-14 pb-10 sm:pt-20">
        <p className="text-xs uppercase tracking-eyebrow text-muted">Percho for Agents</p>
        <h1 className="mt-4 font-serif text-4xl leading-tight text-ink sm:text-5xl">
          Ten photos of a neighborhood. A film with your name on it.
        </h1>
        <p className="mt-5 text-base text-ink2 sm:text-lg">
          Neighborhood Spotlight turns your own photos of a community into a one-minute narrated
          film — your name and card on it, your own voice if you like — with a link to send to
          clients. Free during the Atlanta beta.
        </p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <a
            href={APP_STORE_URL}
            className="btn-primary inline-flex w-full items-center justify-center rounded-lg px-6 py-3 text-base font-medium sm:w-auto"
          >
            Get Percho on the App Store →
          </a>
          <a
            href={SAMPLE_FILM}
            className="inline-flex w-full items-center justify-center rounded-lg border border-line px-6 py-3 text-base font-medium text-ink hover:bg-surface sm:w-auto"
          >
            Watch a sample film
          </a>
        </div>

        <p className="mt-4 text-sm text-muted">
          iPhone only for now.{' '}
          <a href="#waitlist" className="text-ink underline hover:text-ink/80">
            No iPhone? Leave your number
          </a>
          {' · '}
          <a href={BUYER_HOME} className="text-ink underline hover:text-ink/80">
            Not an agent?
          </a>
        </p>
      </section>

      {/* Benefits */}
      <section className="mx-auto max-w-5xl px-5 py-12">
        <div className="grid gap-4 sm:grid-cols-3">
          <BenefitCard
            icon={<Video className="h-6 w-6" aria-hidden="true" />}
            title="A film, not a photo grid"
            body="About a minute, narrated, cut from your photos and video. On the neighborhood's page buyers also see nearby schools, the drive to the highway and home values."
          />
          <BenefitCard
            icon={<Phone className="h-6 w-6" aria-hidden="true" />}
            title="Your card on it"
            body="Your name, photo and brokerage travel with the film. A buyer taps your name to call or email you directly — nothing is resold, nothing goes through us."
          />
          <BenefitCard
            icon={<Flag className="h-6 w-6" aria-hidden="true" />}
            title="First in holds the neighborhood"
            body="If Percho has no film of that community yet, yours becomes the one buyers see in the app, credited to you."
          />
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-3xl px-5 py-12">
        <h2 className="font-serif text-2xl text-ink sm:text-3xl">How it works</h2>
        <ol className="mt-6 space-y-4">
          <Step
            n={1}
            title="Open Percho → You → I'm an agent"
            body="Your name, your brokerage, and a phone number or an email."
          />
          <Step
            n={2}
            title="New spotlight — take photos or choose from your library"
            body="About ten is enough: the entrance, the streets, the pool, the clubhouse, the park. Video works too."
          />
          <Step
            n={3}
            title="Confirm the neighborhood"
            body="The app reads it from where the photos were taken. If it can't, type the name."
          />
          <Step
            n={4}
            title="We make the film — usually within a day"
            body="It appears under My Spotlights with a link to share."
          />
        </ol>
        <p className="mt-6 text-sm text-ink2">
          Use photos and video you took or have the right to use — not MLS listing photos. We watch
          every Spotlight before it goes live.
        </p>
      </section>

      {/* Form for agents the app cannot serve yet */}
      <section id="waitlist" className="mx-auto max-w-2xl px-5 py-12">
        <div>
          <h2 className="font-serif text-2xl text-ink sm:text-3xl">
            No iPhone, or want a hand with your first one?
          </h2>
          <p className="mt-2 text-sm text-ink2">
            Leave your details and we'll be in touch this week.
          </p>
        </div>

        <div className="mt-6">
          <WaitlistForm source={src} />
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-3xl px-5 py-12">
        <h2 className="font-serif text-2xl text-ink">FAQ</h2>
        <div className="mt-4 divide-y divide-line rounded-2xl border border-line bg-surface">
          <Faq q="Is this free?" a="Yes — free during the Atlanta beta." />
          <Faq
            q="Who owns what I upload?"
            a="You do. Percho uses it to make your Spotlight and its film of that neighborhood, with credit to you. You can switch a Spotlight off or delete it, with its material, at any time."
          />
          <Faq
            q="Can it be my voice?"
            a="Yes. Read a short passage in the app once, and your Spotlights can be narrated in your voice."
          />
          <Faq
            q="What if Percho already has a film of the neighborhood?"
            a="Percho's film stays in the feed. Yours plays, with your card, for everyone who opens your link."
          />
          <Faq q="What markets?" a="Atlanta metro only right now." />
          <Faq
            q="Do you show listings?"
            a="Not yet. Percho today is about the neighborhood — the step before a buyer picks a home."
          />
        </div>
      </section>

      {/* Footer CTA */}
      <section className="mx-auto max-w-3xl px-5 py-12 text-center">
        <p className="text-base text-ink2">
          <span className="text-ink">Still thinking?</span> Email the founder directly:{' '}
          <a href="mailto:founder@percho.co" className="text-ink underline hover:text-ink/80">
            founder@percho.co
          </a>
        </p>
      </section>

      {/* Footer */}
      <footer className="border-t border-line py-8">
        <div className="mx-auto flex max-w-5xl flex-col items-center gap-3 px-5 text-sm text-ink2 sm:flex-row sm:justify-between">
          <p>© {new Date().getFullYear()} Percho</p>
          <nav className="flex gap-5">
            <a href="/privacy" className="hover:text-ink">
              Privacy
            </a>
            <a href="/terms" className="hover:text-ink">
              Terms
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}

function BenefitCard({
  icon,
  title,
  body,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
}) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-6">
      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-ink/5 text-ink">
        {icon}
      </div>
      <h3 className="mt-4 font-serif text-lg text-ink">{title}</h3>
      <p className="mt-2 text-sm text-ink2">{body}</p>
    </div>
  );
}

function Step({ n, title, body }: { n: number; title: string; body: string }) {
  return (
    <li className="flex gap-4 rounded-xl border border-line bg-surface p-4">
      <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-ink text-sm font-medium text-surface">
        {n}
      </span>
      <span>
        <span className="block text-sm font-medium text-ink sm:text-base">{title}</span>
        <span className="mt-1 block text-sm text-ink2">{body}</span>
      </span>
    </li>
  );
}

function Faq({ q, a }: { q: string; a: string }) {
  return (
    <details className="group p-5">
      <summary className="cursor-pointer list-none text-sm font-medium text-ink group-open:mb-2">
        {q}
      </summary>
      <p className="text-sm text-ink2">{a}</p>
    </details>
  );
}
