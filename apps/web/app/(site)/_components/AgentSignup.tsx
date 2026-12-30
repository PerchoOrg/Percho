'use client';

import { HELLO_EMAIL } from '@/lib/copy/site';
import { type FormEvent, useState } from 'react';
import { channel } from './channel';

type State = 'idle' | 'sending' | 'sent' | 'failed';

const WORDS = {
  updates: {
    label: 'Not ready yet? Get agent updates',
    button: 'Keep me posted',
    note: 'We write only when there is news for agents.',
  },
  android: {
    label: 'The app is on iPhone today. Tell me when Android is ready',
    button: 'Tell me',
    note: 'One email, when the Android app is out.',
  },
} as const;

/**
 * An agent's email address, left on the page (`/api/site/agent-signup`): for
 * news, or for word when the Android app is out. `askPlace` adds where they
 * would like a tour — what the page's "Tell us where" leads to.
 */
export function AgentSignup({
  wants,
  askPlace = false,
}: {
  wants: keyof typeof WORDS;
  askPlace?: boolean;
}) {
  const [state, setState] = useState<State>('idle');
  const words = WORDS[wants];

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    setState('sending');
    try {
      const res = await fetch('/api/site/agent-signup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...data, wants, source: channel() }),
      });
      setState(res.ok ? 'sent' : 'failed');
    } catch {
      setState('failed');
    }
  }

  if (state === 'sent') {
    return <output className="signup-done">Thank you. We have your address.</output>;
  }

  return (
    <form className="signup" onSubmit={onSubmit}>
      <label>
        {words.label}
        <input
          name="email"
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          placeholder="you@brokerage.com"
        />
      </label>
      {askPlace ? (
        <label>
          A neighborhood or city you would like a tour of (optional)
          <input name="place" maxLength={160} />
        </label>
      ) : null}
      <input
        className="trap"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        defaultValue=""
      />
      <button className="btn" type="submit" disabled={state === 'sending'}>
        {state === 'sending' ? 'Sending…' : words.button}
      </button>
      {state === 'failed' ? (
        <p className="alert" role="alert">
          That did not go through. Try again, or write to {HELLO_EMAIL}.
        </p>
      ) : (
        <p className="note">{words.note}</p>
      )}
    </form>
  );
}
