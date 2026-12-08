import { createClient } from '@/lib/supabase/server';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppLink, AppNote } from '../_components/AppLink';
import { AppQr } from '../_components/AppQr';

export const metadata = { title: 'You are signed in', robots: { index: false } };

/**
 * `/welcome` — where a sign-in on the site lands (phase816). The account is
 * real and is the one the app uses; the site has nothing more to do with it,
 * so the page says so and points at the app.
 */
export default async function WelcomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const { data: agent } = await supabase
    .from('agents')
    .select('is_admin')
    .eq('user_id', user.id)
    .maybeSingle();

  return (
    <section className="end">
      <div className="wrap">
        <p className="eyebrow">Signed in{user.email ? ` as ${user.email}` : ''}</p>
        <h2>Percho lives in the app.</h2>
        <p className="sub center">
          Your account is ready. Open the Percho app on your iPhone and sign in with the same email
          to watch tours, save neighborhoods and, if you are an agent, share them.
        </p>
        <AppLink source="landing-welcome" className="btn">
          Get the iPhone app
        </AppLink>
        <AppNote />
        <AppQr />
        <form action="/api/auth/signout" method="post" className="signout">
          {agent?.is_admin ? <Link href="/admin">Admin console</Link> : null}
          <button type="submit">Sign out</button>
        </form>
      </div>
    </section>
  );
}
