'use client';

/**
 * Who is answering (phase1636). Owner, 2026-12-31: 「每个人可以自己打开之后 去 claim
 * 自己的名字」 — on a link for several, the names the agent typed; on one
 * client's link that somebody has answered on already, whether this is them.
 * Anybody else types their name and has a list of their own.
 *
 * It can be passed by: looking asks nothing. The first answer asks again; on a
 * link for anyone, with no names on it, that is the one time it asks.
 */
import type { PickWho } from '@/lib/picks/server';
import { useState } from 'react';
import { Sheet } from './AppDoor';
import type { Words } from './words';

const GREEN = '#0E4534';
const ROW =
  'flex min-h-[52px] w-full items-center rounded-2xl border-[1.5px] border-[#E2E2E2] px-4 text-left text-[17px] font-semibold';

type Name = PickWho['names'][number];

/**
 * Who the page takes them for, under the letter (phase1643). Owner, 2026-12-31,
 * first to open a list for one client: 「我打开这个网页链接这个页面我也没法认证自己是不是…？」
 * — nobody had answered on it, so nothing asked, and the page said who he was
 * only at its foot. Asked until they say or answer, and it stands in no one's
 * way; from then on it is a line.
 */
export function AsWho({
  w,
  name,
  asks,
  onYes,
  onOther,
}: {
  w: Words;
  name: string;
  asks: boolean;
  onYes: () => Promise<void>;
  onOther: () => void;
}) {
  const [sending, setSending] = useState(false);
  if (!asks)
    return (
      <p className="mt-2 text-[13px] text-[#5E5E5E]">
        {w.answeringAs(name)}{' '}
        <button
          type="button"
          onClick={onOther}
          className="font-semibold underline underline-offset-2"
          style={{ color: GREEN }}
        >
          {w.notYou}
        </button>
      </p>
    );
  return (
    <section className="mt-4 rounded-2xl bg-[#E2EDE7] p-3.5">
      <h2 className="text-[17px] font-bold leading-tight">{w.areYou(name)}</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={sending}
          onClick={() => {
            setSending(true);
            void onYes().finally(() => setSending(false));
          }}
          className="min-h-[44px] flex-1 whitespace-nowrap rounded-xl px-3 text-[15px] font-semibold text-white disabled:opacity-50"
          style={{ background: GREEN }}
        >
          {w.yesIAm(name)}
        </button>
        <button
          type="button"
          disabled={sending}
          onClick={onOther}
          className="min-h-[44px] flex-1 whitespace-nowrap rounded-xl border-[1.5px] bg-white px-3 text-[15px] font-semibold"
          style={{ color: GREEN, borderColor: GREEN }}
        >
          {w.someoneElse}
        </button>
      </div>
    </section>
  );
}

export function WhoSheet({
  w,
  names,
  onSay,
  onClose,
}: {
  w: Words;
  names: readonly Name[];
  /** Resolves to false when it did not go through, 'taken' when another account has the name. */
  onSay: (say: { id: string } | { name: string }) => Promise<'ok' | 'taken' | 'failed'>;
  onClose: () => void;
}) {
  const only = names.length === 1 ? names[0] : undefined;
  const [typing, setTyping] = useState(names.length === 0);
  /** A name somebody has answered under: asked once more, so nobody answers over another. */
  const [again, setAgain] = useState<Name | null>(null);
  const [name, setName] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'taken' | 'failed'>('idle');
  const say = async (what: { id: string } | { name: string }) => {
    setState('sending');
    const came = await onSay(what);
    if (came !== 'ok') setState(came);
  };
  const sending = state === 'sending';
  const pick = (n: Name) => {
    // On one client's own link the question is that already.
    if (n.taken === 'no' || only) void say({ id: n.id });
    else setAgain(n);
  };
  const title = again
    ? w.openedBefore(again.name)
    : only && !typing
      ? w.areYou(only.name)
      : w.whoTitle;
  return (
    <Sheet label={title}>
      <h2 className="text-[22px] font-bold leading-tight [text-wrap:balance]">{title}</h2>
      {again ? (
        <div className="mt-4 space-y-2">
          <button
            type="button"
            disabled={sending}
            onClick={() => void say({ id: again.id })}
            className="min-h-[52px] w-full rounded-2xl px-4 text-[17px] font-semibold text-white disabled:opacity-50"
            style={{ background: GREEN }}
          >
            {w.yesIAm(again.name)}
          </button>
          <button
            type="button"
            disabled={sending}
            onClick={() => setAgain(null)}
            className={`${ROW} justify-center`}
          >
            {w.no}
          </button>
        </div>
      ) : (
        <>
          <p className="mt-2 text-[16px] leading-[1.45] text-[#5E5E5E]">{w.whoLine}</p>
          <div className="mt-4 space-y-2">
            {typing && names.length !== 0
              ? null
              : names.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    disabled={sending}
                    onClick={() => pick(n)}
                    className={ROW}
                  >
                    {only ? w.yesIAm(n.name) : n.name}
                  </button>
                ))}
            {typing ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (name.trim()) void say({ name: name.trim() });
                }}
              >
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={w.yourName}
                  aria-label={w.yourName}
                  autoComplete="name"
                  maxLength={80}
                  className="min-h-[52px] w-full rounded-2xl bg-[#F2F2F2] px-4 text-[17px] outline-none"
                />
                <button
                  type="submit"
                  disabled={sending || !name.trim()}
                  className="mt-2 min-h-[52px] w-full rounded-2xl px-4 text-[17px] font-semibold text-white disabled:opacity-40"
                  style={{ background: GREEN }}
                >
                  {w.goOn}
                </button>
              </form>
            ) : (
              <button
                type="button"
                disabled={sending}
                onClick={() => setTyping(true)}
                className={ROW}
              >
                {w.someoneElse}
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="mt-2 min-h-[48px] w-full text-[16px] font-semibold"
            style={{ color: GREEN }}
          >
            {names.length === 0 ? w.notNow : w.justLooking}
          </button>
        </>
      )}
      {state === 'taken' || state === 'failed' ? (
        <p className="mt-2 text-[14px] text-[#B3261E]">
          {state === 'taken' ? w.nameTaken : w.sendFailed}
        </p>
      ) : null}
    </Sheet>
  );
}
