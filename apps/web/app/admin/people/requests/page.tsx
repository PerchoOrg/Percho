/**
 * /admin/people/requests — what buyers and agents asked of us and waits on
 * someone (phase1684): the places they want filmed, and the reviews they wrote,
 * which were at the foot of the Dashboard.
 */
import { requireAdmin } from '@/lib/auth/require-admin';
import { readAsked } from '@/lib/usage/asked-read';
import { redirect } from 'next/navigation';
import { AskedPlaces } from '../_components/AskedPlaces';
import { ReviewList } from '../_components/ReviewList';
import { readReviews } from './reviews-read';

export const dynamic = 'force-dynamic';

export default async function RequestsPage() {
  const admin = await requireAdmin();
  if (!admin) redirect('/auth/continue?redirect=%2Fadmin%2Fpeople%2Frequests');
  const [asked, reviews] = await Promise.all([readAsked(), readReviews()]);
  const waiting = reviews.filter((r) => r.waiting);
  const rest = reviews.filter((r) => !r.waiting);
  return (
    <div className="space-y-8">
      <AskedPlaces {...asked} />
      <section id="reviews" className="scroll-mt-16 space-y-2">
        <h2 className="font-semibold text-base">Reviews to approve</h2>
        <p className="text-ink2 text-xs">
          {waiting.length} waiting. A review is shown to nobody until it is approved here. Hide
          takes one off the page; the writer cannot bring it back.
        </p>
        {waiting.length > 0 ? <ReviewList rows={waiting} /> : null}
        {rest.length > 0 ? (
          <details>
            <summary className="cursor-pointer text-ink2 text-sm">
              {rest.length} approved or hidden
            </summary>
            <div className="mt-2">
              <ReviewList rows={rest} />
            </div>
          </details>
        ) : null}
      </section>
    </div>
  );
}
