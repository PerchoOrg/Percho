'use client';

import { PLAIN_BUTTON } from './BoardHead';
import { useWords } from './lang';

/** What changing the order did, and what can be done about it. */
export function OrderBar({
  openingMoved,
  cardsLeft,
  busy,
  tellable,
  canTellAgain,
  onTellAgain,
  onUndo,
}: {
  /** The film opens on a line that was not its first. */
  openingMoved: boolean;
  /** Number cards whose line has no photo left for them. */
  cardsLeft: string[];
  busy: boolean;
  /** Its lines can be written again for an order: a community's film alone. */
  tellable: boolean;
  /** Not with photos marked: sending those back changes the lines too. */
  canTellAgain: boolean;
  onTellAgain: () => void;
  onUndo: () => void;
}) {
  const w = useWords();
  return (
    <div className="mb-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[9px] border border-green/40 bg-green/5 px-2.5 py-2 text-[13px]">
      <span className="mr-auto">
        {w.moved}
        {openingMoved ? (
          <b className="text-amber-800">
            {' '}
            {w.openingMoved}
            {tellable ? ` ${w.betterTold}` : ''}
          </b>
        ) : null}
        {cardsLeft.length > 0 ? <b className="text-amber-800"> {w.cardsLeft(cardsLeft)}</b> : null}
      </span>
      {tellable && canTellAgain ? (
        <button
          type="button"
          disabled={busy}
          title={w.tellAgainHint}
          onClick={onTellAgain}
          className={PLAIN_BUTTON}
        >
          {w.tellAgain}
        </button>
      ) : null}
      <button type="button" disabled={busy} onClick={onUndo} className={PLAIN_BUTTON}>
        {w.orderBack}
      </button>
    </div>
  );
}
