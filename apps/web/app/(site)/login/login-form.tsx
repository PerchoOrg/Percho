'use client';

import { continueHref } from '@/lib/auth/after-sign-in';
import { createClient } from '@/lib/supabase/client';
import { LoginWithPassword } from '@/lib/zod/auth';
import { useState } from 'react';

type Status = 'idle' | 'sending' | 'error';

export function LoginForm({ redirect }: { redirect?: string }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('sending');
    setError(null);

    const parsed = LoginWithPassword.safeParse({ email, password });
    if (!parsed.success) {
      setStatus('error');
      setError(parsed.error.issues[0]?.message ?? 'Invalid input');
      return;
    }

    const supabase = createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword(parsed.data);

    if (signInError) {
      setStatus('error');
      // Supabase returns a generic "Invalid login credentials" — keep that
      // verbatim; it's intentionally non-specific to avoid email enumeration.
      setError(signInError.message);
      return;
    }

    // Force a full reload so server components observe the new auth cookies.
    window.location.assign(continueHref(redirect));
  }

  return (
    <form onSubmit={handleSubmit}>
      <h1>Sign in</h1>
      <p className="sub">The account you use in the Percho app.</p>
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
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={status === 'sending'}
          placeholder="••••••••"
        />
      </label>
      <button
        type="submit"
        disabled={status === 'sending' || email.length === 0 || password.length === 0}
        className="btn"
      >
        {status === 'sending' ? 'Signing in…' : 'Continue'}
      </button>
      {error ? (
        <p role="alert" className="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
