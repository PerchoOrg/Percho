'use client';

/**
 * A film's photos in its order, framed as the film frames them, each line
 * under the photos it is spoken over (phase1264). A tap opens the photo.
 */
import type { BoardGroup } from '@/lib/review/board-view';
import type { BoardShot } from '@/lib/review/boards';
import { useWords } from './lang';

export function ShotStrip({
  shots,
  groups,
  whole = false,
  onOpen,
}: {
  shots: readonly BoardShot[];
  groups: readonly BoardGroup[];
  /** Every line in full; a list keeps three rows of each, and the large view has the rest. */
  whole?: boolean;
  onOpen: (n: number) => void;
}) {
  const w = useWords();
  return (
    <div className="flex flex-wrap gap-x-2.5 gap-y-3 [--shot:72px] sm:[--shot:104px]">
      {groups.map((g) => (
        // As wide as its photos, so the line under them wraps to that and no wider.
        <div
          key={g.from}
          className={`max-w-full ${whole ? 'min-w-[216px]' : ''}`}
          style={{ width: `calc(${g.to - g.from + 1} * (var(--shot) + 4px) - 4px)` }}
        >
          <div className="flex flex-wrap items-start gap-1">
            {shots.slice(g.from - 1, g.to).map((s) => (
              <button
                key={s.n}
                type="button"
                onClick={() => onOpen(s.n)}
                aria-label={w.photoAria(s.n, s.label)}
                className="block w-[--shot] shrink-0 p-0 text-left"
              >
                <span className="relative block aspect-[9/16] w-full overflow-hidden rounded-md bg-line outline-[3px] hover:outline hover:outline-green">
                  {s.thumb ? (
                    <img
                      src={s.thumb}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                  <span className="absolute top-1 left-1 rounded bg-black/60 px-1 font-semibold text-[11px] text-white">
                    {s.n}
                  </span>
                </span>
                <span className="mt-0.5 line-clamp-2 text-[11px] text-ink leading-tight">
                  {s.label}
                </span>
              </button>
            ))}
          </div>
          {g.say ? (
            <p
              title={g.say}
              className={`mt-1 mb-0 border-line border-t pt-1 leading-snug ${
                whole ? 'text-[13px]' : 'line-clamp-3 text-[11.5px] text-ink2'
              }`}
            >
              {g.zh ?? g.say}
            </p>
          ) : null}
        </div>
      ))}
    </div>
  );
}
