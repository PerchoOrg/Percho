/**
 * A city's or a metro area's research, opened from its line in the production
 * table (phase1333): the prompt, the facts, and what came back, in lists.
 */
import type { WiderResearch as Research, ResearchLine } from '@/lib/review/wider-research';
import type { MakeWords } from '../make-words';
import type { ReviewWords } from '../words';
import { BoardFactsList, Source } from './BoardFactsList';
import { Entry, Fold, ResearchCard } from './ResearchList';

export function WiderResearch({
  name,
  version,
  research: r,
  factsAsked,
  now,
  w,
  mw,
}: {
  name: string;
  /** The version of the prompt it was asked with, as its line in the table has it. */
  version: number | undefined;
  research: Research;
  factsAsked: boolean;
  now: number;
  w: ReviewWords;
  mw: MakeWords;
}) {
  return (
    <ResearchCard
      name={name}
      version={version}
      about={[r.model, `${w.stamp(r.since)} (${w.ago(r.since, now)})`]}
      prompt={r.prompt}
      w={w}
    >
      {r.angle ? (
        <p className="mt-2.5 mb-0 border-line border-t pt-2 text-[14px]">{r.angle}</p>
      ) : null}
      <div className="mt-1 text-[12.5px] text-ink2">
        {r.sites.length > 0 ? mw.officialSite : mw.noOfficialSite}
        {r.sites.map((site) => (
          <Source key={site} of={site} />
        ))}
      </div>
      {r.facts || factsAsked ? (
        <BoardFactsList facts={r.facts} />
      ) : (
        <p className="mt-3 mb-0 border-line border-t pt-2.5 text-[12.5px] text-ink2">
          {mw.factsNotAsked}
        </p>
      )}
      {r.sections.map((s) => {
        const title = `${mw.sections[s.key]} · ${s.lines.length}`;
        return s.shut ? (
          <Fold key={s.key} title={title}>
            <Lines lines={s.lines} />
          </Fold>
        ) : (
          <div key={s.key} className="mt-3">
            <div className="mb-1 font-semibold text-[13px]">{title}</div>
            <Lines lines={s.lines} />
          </div>
        );
      })}
    </ResearchCard>
  );
}

function Lines({ lines }: { lines: ResearchLine[] }) {
  return (
    <div className="grid gap-x-5 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
      {lines.map((l) => (
        <Entry key={`${l.name}|${l.says}`} {...l} />
      ))}
    </div>
  );
}
