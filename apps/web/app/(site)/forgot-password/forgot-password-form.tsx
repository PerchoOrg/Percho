'use client';

import { createClient } from '@/lib/supabase/client';
import { Email } from '@/lib/zod/auth';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

type Status = 'idle' | 'sending' | 'error';

export function ForgotPasswordForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('sending');
    setError(null);

    const parsed = Email.safeParse(email);
    if (!parsed.success) {
      setStatus('error');
      setError('Enter a valid email.');
      return;
    }

    const supabase = createClient();
    // Note: we do NOT pass redirectTo here. The Supabase email template should
    // surface {{ .Token }} (a numeric OTP, 6-10 digits) instead of a magic link,
    // user enters that OTP on /reset-password. Link-based fallback still works
    // via /auth/callback if the template includes {{ .ConfirmationURL }}.
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(parsed.data);

    // Anti-enumeration: never disclose whether an email exists. Always advance
    // to the OTP entry step. If the email is unregistered, the OTP they enter
    // will fail at verifyOtp time with a generic "invalid token" error.
    if (resetError) {
      // Still log the error for ourselves — but don't leak to the UI.
      console.error('resetPasswordForEmail error:', resetError.message);
    }

    router.push(`/reset-password?email=${encodeURIComponent(parsed.data)}`);
  }

  return (
    <form onSubmit={handleSubmit}>
      <h1>Forgot password</h1>
      <p className="sub">
        Enter your email. We&apos;ll send a 6-digit code to reset your password.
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
      <button type="submit" disabled={status === 'sending' || email.length === 0} className="btn">
        {status === 'sending' ? 'Sending…' : 'Send code'}
      </button>
      {error ? (
        <p role="alert" className="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
