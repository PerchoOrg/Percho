'use client';

import { continueHref } from '@/lib/auth/after-sign-in';
import { createClient } from '@/lib/supabase/client';
import { SignupWithPassword } from '@/lib/zod/auth';
import { useState } from 'react';

type Status = 'idle' | 'sending' | 'sent' | 'error';

export function SignupForm({ redirect }: { redirect?: string }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('sending');
    setError(null);

    const parsed = SignupWithPassword.safeParse({ email, password, confirm, role: 'buyer' });
    if (!parsed.success) {
      setStatus('error');
      setError(parsed.error.issues[0]?.message ?? 'Invalid input');
      return;
    }

    const supabase = createClient();
    const callback = new URL('/auth/callback', window.location.origin);
    if (redirect) callback.searchParams.set('redirect', redirect);

    const { data, error: signUpError } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        emailRedirectTo: callback.toString(),
        data: { role: parsed.data.role },
      },
    });

    if (signUpError) {
      setStatus('error');
      setError(signUpError.message);
      return;
    }

    // With email confirmation OFF (internal beta), Supabase returns a session
    // immediately and the user is logged in. With it ON (post-GA), `session`
    // is null and we show the confirm-email screen.
    if (data.session) {
      window.location.assign(continueHref(redirect));
      return;
    }
    setStatus('sent');
  }

  if (status === 'sent') {
    return (
      <div>
        <h1>Check your inbox</h1>
        <p className="sub">
          We sent a confirmation link to <span>{email}</span>.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      <h1>Create account</h1>
      <p className="sub">
        One account for the site and the Percho app. Agents: register as an agent in the app after
        you sign in.
      </p>

      <label className="field">
        <span>Email</span>
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={status === 'sending'}
          placeholder="you@example.com"
        />
      </label>
      <label className="field">
        <span>Password</span>
        <input
          type="password"
          required
          autoComplete="new-password"
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={status === 'sending'}
          placeholder="At least 8 characters"
        />
      </label>
      <label className="field">
        <span>Confirm password</span>
        <input
          type="password"
          required
          autoComplete="new-password"
          minLength={8}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          disabled={status === 'sending'}
          placeholder="Re-enter password"
        />
      </label>
      <button
        type="submit"
        disabled={
          status === 'sending' ||
          email.length === 0 ||
          password.length === 0 ||
          confirm.length === 0
        }
        className="btn"
      >
        {status === 'sending' ? 'Creating account…' : 'Create account'}
      </button>
      {error ? (
        <p role="alert" className="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
