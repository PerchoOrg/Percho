import { LegalLayout } from '../_components/LegalLayout';

export const metadata = {
  title: 'Privacy Policy — Percho',
  description: 'How Percho collects, uses, and protects your information.',
};

/*
 * What the iOS app and the site do with a person's information. It is the URL
 * App Store Connect points at, and the app's You tab links to it.
 *
 * Rewritten 2026-12-08 (phase813; owner: 「这个是9月份的 需要根据最新的context
 * 更新」) from the September text, against the code as it stood: sign-in is
 * Apple / Google / email and password; reviews show when written (a team
 * member no longer reads each first); people send photos, video and a voice
 * recording (`/api/mobile/contributions`, Spotlights) that AI models process;
 * the app reads location only while a Spotlight photo is taken
 * (`lib/agent/device.ts`); a home's "Request a tour" posts `/api/leads`, while
 * an agent's Call and Email open the phone's own apps. Messages to an agent
 * are kept by Percho (phase1137).
 * Read against the code again 2026-12-22 (phase1160; owner: 「每个能点击的网页
 * 也重新review一下 保证是正确」), four things were not so: nothing saves without
 * an account, and a saved city stays on the phone (`state/saved.ts`); a review
 * waits to be read (phase631 — the "no longer" above was already out of
 * date when it was written); the phone's notification token is kept (phase945);
 * an address typed into Search goes to Google's geocoder (phase977).
 * Agent updates added 2026-12-30, with the form on the Agents page (`agent_signups`).
 * Change what the product collects and this page has to change with it.
 * NOT reviewed by counsel.
 */
export default function PrivacyPage() {
  return (
    <LegalLayout eyebrow="Legal" title="Privacy Policy" updated="December 31, 2026">
      <p>
        This Privacy Policy describes how Percho, Inc. (&ldquo;Percho&rdquo;, &ldquo;we&rdquo;,
        &ldquo;us&rdquo;) collects, uses, and shares information when you use the Percho iOS app,
        percho.co, and related services (together, the &ldquo;Service&rdquo;).
      </p>
      <p>
        The short version: you can watch every tour without an account. If you sign in, we keep your
        saves on your account. If you send us photos, video or a review, we use them as described
        here. We do not sell your information and we do not show ads.
      </p>

      <h2>1. Information we collect</h2>
      <ul>
        <li>
          <strong>Account information</strong> — when you sign in with Apple, with Google, or with
          an email address and a password, we store the email address (or the private relay address
          Apple provides) and a user id. A password is kept only in hashed form by our
          authentication provider; we cannot read it. Apple or Google may also share your name; we
          use it only as the name an agent sees when you send them a message.
        </li>
        <li>
          <strong>Saves</strong> — saving needs an account. The neighborhoods and homes you save are
          stored on your account so they follow you across devices; cities you save are kept on your
          phone.
        </li>
        <li>
          <strong>What you tell the app</strong> — your answers to its opening questions (what
          brings you here, a budget), what you search for, the filters you set, and neighborhoods
          you ask us to add.
        </li>
        <li>
          <strong>Usage information</strong> — which tours and pages you open, how long you watch,
          and what you save, skip or share. In the app this is keyed to a random identifier
          generated on your phone and kept in its keychain, so it stays the same if you delete and
          reinstall the app; if you are signed in it is also linked to your account. If something in
          the app fails, it also sends us the error and the page it happened on. We use all of it to
          order the feed, to see which features work and to fix what does not.
        </li>
        <li>
          <strong>Reviews</strong> — if you review a neighborhood, we store the rating and text with
          your account. A person on our team reads a review before it is shown to other people, and
          it is shown without your name or email. We can hide a review that breaks our Terms.
        </li>
        <li>
          <strong>Photos, video and voice you send</strong> — if you send us material of a
          neighborhood or a city, or make a Neighborhood Spotlight as an agent, we store the files,
          where and when each was taken if the file says so, and the name you choose to be credited
          by. When you take a photo or video in the app for a Spotlight, the app reads where you are
          at that moment, to know which neighborhood it is. An agent may record their voice so that
          a Spotlight is narrated in it.
        </li>
        <li>
          <strong>Agent profiles</strong> — if you register as an agent: your name, brokerage,
          license number if you give one, a phone number or email address, and a photo. These are
          shown publicly with your Spotlights and with tours you share.
        </li>
        <li>
          <strong>Feedback</strong> — what you write in the app&apos;s feedback form, with your
          account if you are signed in.
        </li>
        <li>
          <strong>Agent updates</strong> — if you leave your email address on our page for agents,
          we keep it with what you asked for (news for agents, or word when the Android app is out),
          the neighborhood you named if you named one, and which of our links brought you. We use it
          to write to you about that and nothing else. Email us to be taken off.
        </li>
        <li>
          <strong>Notifications</strong> — if you allow them, we keep your phone&apos;s notification
          token with your account, to tell you when an agent has answered you or when a list you
          follow has new homes. Signing out removes it.
        </li>
        <li>
          <strong>Tour requests</strong> — when you ask for a tour of a home in the app, you give us
          your name, email address, an optional phone number and a message. We forward these to the
          agent you are with in the app — the one who sent you a list or who you write to. If there
          is none, Percho receives them and may pass them to an agent who can show you the home. We
          keep a copy so we can follow up.
        </li>
        <li>
          <strong>Messages with an agent</strong> — what you and an agent write to each other in the
          app, and the neighborhood you wrote from. The agent sees your name and your messages, not
          your email address or your saves. Percho&apos;s team reads a conversation only if one of
          you reports it, or to keep the Service safe. Call and Email are different: they open your
          phone&apos;s own apps, and Percho does not see what is said there.
        </li>
        <li>
          <strong>Technical logs</strong> — our hosting providers record standard request logs (IP
          address, device and app version, time) for security and debugging, retained briefly.
        </li>
      </ul>
      <p>
        We do not collect your contacts or an advertising identifier. The app reads your location
        only at the moment described above and never in the background, and it opens only the photos
        you choose.
      </p>

      <h2>2. How we use information</h2>
      <ul>
        <li>
          To operate the Service: show you tours and homes, keep your saves, and route tour requests
          to agents.
        </li>
        <li>To order what you see by what you have told us you care about.</li>
        <li>
          To make tours. Material you send is processed with automated tools, including AI models,
          that label photos, add camera movement, and write and voice narration.
        </li>
        <li>To show reviews and the names credited on a tour.</li>
        <li>
          To see which features are used, and to prevent fraud, abuse and violations of our Terms.
        </li>
        <li>
          To send transactional email, such as a sign-in code or word that an agent has answered
          you. We do not send marketing email without asking first, and we do not sell your email.
        </li>
      </ul>

      <h2>3. Sharing</h2>
      <p>
        Some things are public by their nature: a review (without your name), a Spotlight and the
        agent profile on it, and the name you asked to be credited by.
      </p>
      <p>
        Beyond that, we share information with: (a) service providers that run our infrastructure
        under data-processing terms — database and authentication (Supabase), hosting (Vercel),
        video delivery (Cloudflare), email (Resend), sign-in (Apple and Google), notifications
        (Apple), finding an address you type into Search (Google Maps) and app updates (Expo); (b)
        AI service providers that process photos, video and voice recordings to make tours — Google,
        and video models reached through OpenRouter; (c) the agent you are with, or one who can show
        you the home, when you request a tour, and an agent you write to; (d) law enforcement when
        required by valid legal process. We do not sell personal information, and we do not share it
        with advertisers or data brokers.
      </p>

      <h2>4. Your choices</h2>
      <ul>
        <li>
          <strong>Delete your account</strong> in the app: You, then Settings, then Delete account
          (in an older version of the app: You, then your account, then Delete account). This
          permanently removes your account, your saves, your reviews and your messages.
        </li>
        <li>
          <strong>Take back what you sent.</strong> To have photos, video or a voice recording
          removed — including from a tour they are part of — email{' '}
          <a href="mailto:legal@percho.co">legal@percho.co</a>.
        </li>
        <li>
          <strong>Edit a review</strong> from the neighborhood&apos;s page at any time. To remove
          one entirely, email us or delete your account.
        </li>
        <li>
          <strong>Permissions.</strong> Location, photos, camera, microphone and notifications are
          each asked for when first needed and can be turned off in iOS Settings.
        </li>
        <li>
          Request a copy of your data, or ask us to delete it, by emailing{' '}
          <a href="mailto:legal@percho.co">legal@percho.co</a>.
        </li>
        <li>
          California residents have rights under the CCPA; EU/UK residents under GDPR. Email us to
          exercise them.
        </li>
      </ul>

      <h2>5. Cookies</h2>
      <p>
        On the website we use first-party cookies to keep you signed in. We count page views and
        taps on links to the App Store, without identifying who made them. On a page of picks an
        agent has sent you, we record what you open and answer there for that agent, and keep a
        random identifier in your browser so that one visitor&rsquo;s visits can be told from
        another&rsquo;s; it is not linked to your name or to an account. The app uses no cookies. We
        use no third-party advertising cookies or trackers.
      </p>

      <h2>6. Retention</h2>
      <p>
        Account data is kept until you delete your account. Tour requests are kept for as long as
        the agent may reasonably need to follow up. Messages are kept until either of you deletes
        your account. Material you sent is kept for as long as it is used in a tour, or until you
        ask us to remove it. Usage information is kept under the random identifier; once you delete
        your account it can no longer be linked to an account.
      </p>

      <h2>7. Children</h2>
      <p>
        The Service is not directed to children under 13, and we do not knowingly collect
        information from them.
      </p>

      <h2>8. Changes</h2>
      <p>
        We will post material changes to this policy on this page and update the &ldquo;Last
        updated&rdquo; date.
      </p>

      <h2>9. Contact</h2>
      <p>
        Email <a href="mailto:legal@percho.co">legal@percho.co</a> with privacy questions or
        requests.
      </p>
    </LegalLayout>
  );
}
