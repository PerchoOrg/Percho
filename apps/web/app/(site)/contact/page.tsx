import { HELLO_EMAIL } from '@/lib/copy/site';
import { LegalLayout } from '../_components/LegalLayout';

export const metadata = {
  title: 'Contact — Percho',
  description: 'How to reach Percho.',
};

/**
 * `/contact` — one address per kind of message (owner, 2026-12-08: `hello@` is
 * the one in daily use; the others stay, each with one stated purpose). The
 * privacy policy, the terms and the fair-housing page all send people to
 * `legal@`, so that address has to be read.
 */
export default function ContactPage() {
  return (
    <LegalLayout eyebrow="Contact" title="Get in touch.">
      <p>Percho is a small team, and a person reads every message. Use the address that fits.</p>

      <h2>Buyers, and anything else</h2>
      <p>
        <a href={`mailto:${HELLO_EMAIL}`}>{HELLO_EMAIL}</a> — a question about the app, a
        neighborhood you want a tour of, something on a page that looks wrong, or a review you want
        to report.
      </p>

      <h2>Agents and builders</h2>
      <p>
        <a href="mailto:agents@percho.co">agents@percho.co</a> — your agent account, a Neighborhood
        Spotlight, sharing tours, or tours for the communities you build.
      </p>

      <h2>Press</h2>
      <p>
        <a href="mailto:press@percho.co">press@percho.co</a> — media questions and interviews.
      </p>

      <h2>Legal and privacy</h2>
      <p>
        <a href="mailto:legal@percho.co">legal@percho.co</a> — privacy requests, a photo or video
        you own and want taken down, and fair-housing concerns.
      </p>

      <h2>Mailing address</h2>
      <p>
        Percho, Inc.
        <br />
        (Mailing address available on request.)
      </p>
    </LegalLayout>
  );
}
