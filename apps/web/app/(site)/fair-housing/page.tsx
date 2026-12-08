import { LegalLayout } from '../_components/LegalLayout';

export const metadata = {
  title: 'Fair Housing — Percho',
  description:
    'Percho is committed to equal housing opportunity. Learn about your rights and our policies.',
};

export default function FairHousingPage() {
  return (
    <LegalLayout
      eyebrow="Legal"
      title="Fair Housing &amp; Equal Opportunity"
      updated="December 8, 2026"
    >
      <p>
        Percho supports equal housing opportunity and complies with the federal Fair Housing Act and
        applicable state and local laws.
      </p>

      <h2>Protected classes</h2>
      <p>
        It is illegal to discriminate in the sale, rental, or advertising of housing on the basis
        of:
      </p>
      <ul>
        <li>Race or color</li>
        <li>Religion</li>
        <li>National origin</li>
        <li>Sex (including gender identity and sexual orientation)</li>
        <li>Familial status (families with children)</li>
        <li>Disability</li>
        <li>
          Additional classes protected by state or local law (e.g., age, source of income, marital
          status)
        </li>
      </ul>

      <h2>What this means on Percho</h2>
      <ul>
        <li>
          Percho describes places, not people. A tour and its facts are about schools, drives,
          prices, parks and shops. We do not rate a neighborhood by who lives there, or say who a
          neighborhood is for.
        </li>
        <li>
          Narration, Neighborhood Spotlights, agent profiles and reviews must not state preferences
          or limitations based on protected classes (e.g. &ldquo;perfect for a young couple&rdquo;,
          &ldquo;adults only&rdquo;).
        </li>
        <li>
          Agents must not refuse to show or sell a property to a buyer based on a protected class.
        </li>
      </ul>
      <h2>Reporting a violation</h2>
      <p>If you believe something on Percho has violated fair-housing law:</p>
      <ul>
        <li>
          Email us at <a href="mailto:legal@percho.co">legal@percho.co</a> with a link to the tour,
          Spotlight, review or home, and a brief description.
        </li>
        <li>
          File a complaint with the U.S. Department of Housing and Urban Development at{' '}
          <a href="https://www.hud.gov/fairhousing" rel="noreferrer noopener" target="_blank">
            hud.gov/fairhousing
          </a>
          .
        </li>
      </ul>
      <h2>Our role</h2>
      <p>
        Percho is a technology platform, not a real estate broker. We remove tours, Spotlights,
        reviews and agent profiles that violate these policies. We do not arbitrate transactions
        between buyers and agents.
      </p>
    </LegalLayout>
  );
}
