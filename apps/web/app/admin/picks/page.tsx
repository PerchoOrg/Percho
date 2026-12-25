/** /admin/picks — the buyer pages' address until phase1264. Kept: it is in notes and bookmarks. */
import { redirect } from 'next/navigation';

export default function PicksRedirect() {
  redirect('/admin/people/pages');
}
