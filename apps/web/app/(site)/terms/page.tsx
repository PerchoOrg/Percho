import { LegalLayout } from '../_components/LegalLayout';

export const metadata = {
  title: 'Terms of Service — Percho',
  description: 'The terms governing your use of Percho.',
};

/*
 * Rewritten 2026-12-08 (phase813) from the September text for the product as
 * it is: neighborhood tours made with AI-assisted motion and narration, homes
 * from the local MLS, photos / video / voice people send (the licence in §5
 * is the wider one the owner approved on 2026-12-05: every uploader,
 * derivative works, AI processing, use in Percho's tours), Spotlights, shared
 * videos, and a copyright contact with a 24-hour takedown. NOT reviewed by
 * counsel. The governing law is Georgia's, where the company is incorporated
 * (phase1161; owner 2026-12-23: 「好」 — the clause had named Delaware since
 * September).
 * 2026-12-22 (phase1160): a review is read before it shows (phase631); §5 said
 * it showed as soon as it was posted.
 * phase1161: §7 says a buyer can write to an agent in the app (phase1137;
 * owner: 「好」); §10's way to Delete account is the one through Settings,
 * with the older build's beside it while both are on phones.
 */
export default function TermsPage() {
  return (
    <LegalLayout eyebrow="Legal" title="Terms of Service" updated="December 31, 2026">
      <p>
        These Terms of Service (&ldquo;Terms&rdquo;) govern your access to and use of the Percho iOS
        app, percho.co and related services (together, the &ldquo;Service&rdquo;) operated by
        Percho, Inc. (&ldquo;Percho&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;).
      </p>

      <h2>1. Acceptance</h2>
      <p>
        By creating an account or using the Service, you agree to these Terms. If you do not agree,
        do not use the Service.
      </p>

      <h2>2. Eligibility</h2>
      <p>
        You must be at least 18 years old. If you register as an agent, you confirm that the name,
        brokerage and license details you give are true and your own.
      </p>

      <h2>3. Not a brokerage</h2>
      <p>
        Percho is a technology platform. We do not represent buyers or sellers, do not list or sell
        homes, and do not provide legal, tax, or real estate advice. All transactions occur
        off-platform between buyers, sellers, and their licensed representatives.
      </p>

      <h2>4. What Percho shows</h2>
      <p>
        A tour is cut from photographs of a neighborhood or city and the places around it. The
        camera movement in some shots is AI-assisted, and the narration is written and voiced with
        the help of AI. A tour shows a place as it was photographed and may not show it as it is
        today.
      </p>
      <p>
        Figures such as school standing, drive times, flood zone, monthly cost and home prices come
        from public sources and from the local multiple listing service. Homes for sale are provided
        by the local MLS, name their listing broker, and are deemed reliable but not guaranteed.
      </p>

      <h2>5. Your content</h2>
      <p>
        <strong>Photos, video and voice.</strong> When you send us material — photos or video of a
        neighborhood or a city, or what you add to a Neighborhood Spotlight as an agent, including a
        recording of your voice — you confirm that you made it or have the right to use it, and that
        it is not a photo from an MLS listing. You keep ownership. You grant Percho a worldwide,
        non-exclusive, royalty-free license to host, edit, and combine it with other material; to
        add motion, narration and music to it, including with automated and AI tools; and to display
        and distribute the result in Percho&apos;s tours, in the app, on percho.co and in the links
        and videos people share from Percho. Where a tour shows credits, we credit you by the name
        you chose. To have your material taken out, email{' '}
        <a href="mailto:legal@percho.co">legal@percho.co</a>.
      </p>
      <p>
        <strong>Spotlights.</strong> A Neighborhood Spotlight is an agent&apos;s own version of a
        neighborhood and carries that agent&apos;s name. We may decline to publish a Spotlight or
        take one down. Percho&apos;s own tours are the same for everyone and are not edited for an
        agent or a builder.
      </p>
      <p>
        <strong>Reviews.</strong> If you post a review of a neighborhood you confirm that you live
        or have lived there and that it reflects your own experience. You keep ownership of what you
        write and grant Percho the license above to display it. A person on our team reads a review
        before it is shown, and it is shown without your name; we may hide or remove a review at any
        time, without notice. To report a review, email{' '}
        <a href="mailto:hello@percho.co">hello@percho.co</a> and we will respond within 24 hours.
      </p>
      <p>
        You may not send or post content that is infringing, deceptive, defamatory, harassing, that
        identifies a private individual, or that violates fair-housing laws (see{' '}
        <a href="/fair-housing">Fair Housing</a>).
      </p>

      <h2>6. Sharing tours</h2>
      <p>
        You may share any tour by its link. An agent may also download a tour as a video to post or
        send. A shared video carries Percho&apos;s mark and closing page; you may not remove, cover
        or alter them, or present a Percho tour as your own work.
      </p>

      <h2>7. Tour requests and messages</h2>
      <p>
        When you request a tour of a home, we forward your name, contact details and message to the
        agent you are with in the app or, if there is none, to an agent who can show you the home.
        You can also write to an agent in the app; the agent sees
        your name and what you write. The contact button on an agent&apos;s own card opens your
        phone or mail app instead. Percho is not a party to any conversation or transaction that
        follows, and does not guarantee that an agent will respond.
      </p>

      <h2>8. Copyright</h2>
      <p>
        If you believe a photo or video on Percho infringes your copyright, email{' '}
        <a href="mailto:legal@percho.co">legal@percho.co</a> with the tour or page it appears on and
        what you own. We take the material out of every tour it is in within 24 hours of a valid
        notice.
      </p>

      <h2>9. Prohibited conduct</h2>
      <ul>
        <li>Scraping, reverse-engineering, or automated mass-extraction of tours or listings.</li>
        <li>Impersonating an agent, or registering as one when you are not.</li>
        <li>Sending material you do not have the right to use, or MLS listing photos.</li>
        <li>Posting discriminatory content (see Fair Housing).</li>
        <li>Using the Service to send spam or phishing.</li>
      </ul>

      <h2>10. Termination</h2>
      <p>
        We may suspend or terminate accounts that violate these Terms. You may delete your account
        at any time in the app: You, then Settings, then Delete account (in an older version of the
        app: You, then your account, then Delete account).
      </p>

      <h2>11. Disclaimers</h2>
      <p>
        The Service is provided &ldquo;as is&rdquo; without warranties. Tours, figures and
        neighborhood facts are information, not advice, and may be out of date or wrong. Reviews are
        the opinions of their authors. Verify all material details directly — with the listing
        agent, the school district, the county — before making offers or transacting.
      </p>

      <h2>12. Limitation of liability</h2>
      <p>
        To the maximum extent permitted by law, Percho is not liable for indirect, incidental, or
        consequential damages arising from your use of the Service.
      </p>

      <h2>13. Governing law</h2>
      <p>
        These Terms are governed by the laws of the State of Georgia, without regard to
        conflict-of-laws rules.
      </p>

      <h2>14. Changes</h2>
      <p>
        We may update these Terms. Material changes will be posted on this page; continued use after
        changes constitutes acceptance.
      </p>

      <h2>15. Contact</h2>
      <p>
        Questions: <a href="mailto:legal@percho.co">legal@percho.co</a>.
      </p>
    </LegalLayout>
  );
}
