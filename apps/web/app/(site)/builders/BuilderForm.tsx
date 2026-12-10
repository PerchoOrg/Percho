'use client';

import { HELLO_EMAIL } from '@/lib/copy/site';
import { type FormEvent, useState } from 'react';

type State = 'idle' | 'sending' | 'sent' | 'failed';

/**
 * `/builders`' "Talk to us" (phase866): a form that sends from the page, in
 * place of the mailto: link that did nothing on a computer with no mail app.
 * The message reaches the owner as the app's feedback does
 * (`/api/site/builder-enquiry`).
 */
export function BuilderForm() {
  const [state, setState] = useState<State>('idle');

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    setState('sending');
    try {
      const res = await fetch('/api/site/builder-enquiry', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(data),
      });
      setState(res.ok ? 'sent' : 'failed');
    } catch {
      setState('failed');
    }
  }

  if (state === 'sent') {
    return (
      <output className="talk-done">
        <b>Thank you. We have your message.</b>
        <span>We will write back to the address you gave.</span>
      </output>
    );
  }

  return (
    <form className="talk" onSubmit={onSubmit}>
      <label className="field">
        Your name
        <input name="name" required maxLength={120} autoComplete="name" />
      </label>
      <label className="field">
        Company
        <input name="company" maxLength={160} autoComplete="organization" />
      </label>
      <label className="field wide">
        Email
        <input name="email" type="email" required maxLength={254} autoComplete="email" />
      </label>
      <label className="field wide">
        Which communities?
        <textarea name="communities" rows={3} maxLength={2000} />
      </label>
      <input
        className="trap"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        defaultValue=""
      />
      <button className="btn wide" type="submit" disabled={state === 'sending'}>
        {state === 'sending' ? 'Sending…' : 'Send'}
      </button>
      {state === 'failed' ? (
        <p className="alert wide" role="alert">
          That did not go through. Try again, or write to {HELLO_EMAIL}.
        </p>
      ) : null}
    </form>
  );
}
