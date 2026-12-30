'use client';

/**
 * A place's facts under its photos (phase1288): under the three heads its page
 * has (phase1563), each line with the sentence a buyer opens and the page it came from. A tap
 * marks one to leave out. A city's and a metro area's are shown the same way
 * (phase1307); theirs are on no page yet.
 */
import type { BoardDetail } from '@/lib/review/boards';
import type { BoardFacts } from '@/lib/review/facts';
import { factTiers } from '@percho/shared/community-profile';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { boardAction } from './board-api';
import { useWords } from './lang';

const NONE: ReadonlySet<string> = new Set();

export function BoardFactsList({
  facts,
  out = NONE,
  onTap,
  children,
}: {
  facts: BoardFacts | null;
  /** The lines marked to leave out. */
  out?: ReadonlySet<string>;
  /** Marks a line, or takes its mark back; left out where there is nothing to answer. */
  onTap?: (line: string) => void;
  /** What can be done with the marked ones, at the right of the heading. */
  children?: React.ReactNode;
}) {
  const w = useWords();
  if (!facts) return <p className="mt-3 mb-0 text-[12.5px] text-ink2">{w.factsNone}</p>;
  const tiers = factTiers(facts);
  return (
    <div className="mt-3 border-line border-t pt-2.5">
      <div className="mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-ink2">
        <span>
          {facts.kept ? w.factsKept : facts.onPage ? w.factsOnPage : w.factsToCome}
          {onTap ? ` · ${w.factsTap}` : ''}
        </span>
        {children}
      </div>
      <div className="grid items-start gap-x-4 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {(['perk', 'heads_up', 'know'] as const).map((tier) =>
          tiers[tier].length > 0 ? (
            <div key={tier}>
              <div className="mb-1 font-semibold text-[13px]">
                {{ perk: w.factsPerk, know: w.factsKnow, heads_up: w.factsHeadsUp }[tier]}
              </div>
              <div className="space-y-1.5">
                {tiers[tier].map((f) => {
                  const off = out.has(f.line);
                  return (
                    <div key={f.line}>
                      <button
                        type="button"
                        disabled={!onTap}
                        aria-pressed={onTap ? off : undefined}
                        onClick={() => onTap?.(f.line)}
                        title={f.zh ? `${f.line} — ${f.why}` : undefined}
                        className={`block w-full rounded-[9px] border-2 bg-[#eef1ee] px-2.5 py-1.5 text-left ${
                          off
                            ? 'border-red-700'
                            : `border-transparent ${onTap ? 'hover:border-green' : ''}`
                        }`}
                      >
                        <span className="flex items-start gap-2 text-[14px] text-ink leading-snug">
                          <span className={`font-semibold ${off ? 'line-through opacity-60' : ''}`}>
                            {f.zh?.line ?? f.line}
                          </span>
                          {off ? (
                            <span className="ml-auto shrink-0 rounded-full bg-red-700 px-2 font-bold text-[12px] text-white">
                              {w.factsOut}
                            </span>
                          ) : null}
                        </span>
                        <span className="mt-0.5 block text-[12.5px] text-ink2 leading-snug">
                          {f.zh?.why ?? f.why}
                        </span>
                      </button>
                      <Source of={f.source} />
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null,
        )}
      </div>
    </div>
  );
}

/** The page a fact came from, by its site; or that Percho's own research said it. */
export function Source({ of }: { of: string }) {
  const w = useWords();
  const cls = 'ml-2.5 text-[11.5px] text-ink2';
  if (!/^https?:\/\//.test(of) || !URL.canParse(of))
    return <span className={cls}>{w.factsFromNotes}</span>;
  return (
    <a href={of} target="_blank" rel="noreferrer" className={`${cls} underline`}>
      {new URL(of).hostname.replace(/^www\./, '')} ↗
    </a>
  );
}

/** The facts of a film on show: nothing else is being answered, so the marked ones have a button of their own. */
export function FactsOnShow({ board }: { board: BoardDetail }) {
  const router = useRouter();
  const w = useWords();
  const [out, setOut] = useState<ReadonlySet<string>>(NONE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The list re-reads itself; a line gone from it is not still marked.
  const lines = [...(board.facts?.good ?? []), ...(board.facts?.watch ?? [])]
    .map((f) => f.line)
    .filter((l) => out.has(l));
  const takeOff = async () => {
    const kept = board.facts?.kept;
    if (!window.confirm((kept ? w.confirmFactsKept : w.confirmFacts)(lines.length))) return;
    setBusy(true);
    setError(null);
    const r = await boardAction(board.id, { action: 'drop-facts', lines });
    setBusy(false);
    if (r.ok) router.refresh();
    else setError(r.error ?? w.failed);
  };
  return (
    <BoardFactsList
      facts={board.facts}
      out={new Set(lines)}
      onTap={(line) =>
        setOut((was) => {
          const next = new Set(was);
          if (!next.delete(line)) next.add(line);
          return next;
        })
      }
    >
      {lines.length > 0 ? (
        <button
          type="button"
          disabled={busy}
          onClick={takeOff}
          className="rounded-lg border border-red-700 px-3 py-1 font-semibold text-red-700 text-sm hover:bg-red-700 hover:text-white disabled:opacity-50"
        >
          {busy ? w.sending : (board.facts?.kept ? w.leaveFactsOut : w.takeFactsOff)(lines.length)}
        </button>
      ) : null}
      {error ? <span className="text-red-700">{error}</span> : null}
    </BoardFactsList>
  );
}
