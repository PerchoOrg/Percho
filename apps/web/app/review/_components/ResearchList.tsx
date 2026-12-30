/**
 * A community's research (phase1297): the prompt it was asked with, its
 * version, and what came back. Since phase1309 it opens from the community's
 * line in the production table, one at a time; until then ten were printed a
 * page. Nothing here is answered; it is read before the boards are made. A
 * city's and a metro area's are `WiderResearch.tsx`, on the same card.
 */
import { researchVersionOf } from '@/lib/ai/research-versions';
import type { ResearchAnswer, ResearchDetail, Researched } from '@/lib/review/research';
import { factTiers } from '@percho/shared/community-profile';
import type { ReviewWords } from '../words';
import { Source } from './BoardFactsList';

/** The version a stored prompt is a wording of: one that asks the same of the places is the version it is kept under. */
export const versionOf = researchVersionOf;

export function ResearchList({
  items,
  details,
  now,
  w,
}: {
  items: Researched[];
  details: ReadonlyMap<string, ResearchDetail>;
  now: number;
  w: ReviewWords;
}) {
  return items.map((it) => {
    const d = details.get(it.id);
    return (
      <ResearchCard
        key={it.id}
        name={it.name}
        version={versionOf(it.key)}
        about={[it.city, d?.model, `${w.stamp(it.since)} (${w.ago(it.since, now)})`]}
        prompt={d?.prompt}
        w={w}
      >
        {d ? <Answer a={d.answer} w={w} /> : null}
      </ResearchCard>
    );
  });
}

/** A place's name, the version it was asked with and when, the prompt itself, and what came back. */
export function ResearchCard({
  name,
  version,
  about,
  prompt,
  w,
  children,
}: {
  name: string;
  version: number | undefined;
  about: ReadonlyArray<string | null | undefined>;
  prompt: string | undefined;
  w: ReviewWords;
  children: React.ReactNode;
}) {
  const v = version === undefined ? w.noVersion : version === 0 ? w.olderVersion : `v${version}`;
  return (
    <section className="mb-3 rounded-[10px] border border-line bg-surface p-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-semibold text-[16px]">{name}</span>
        <span
          className={`rounded-full px-2 font-semibold text-[12px] ${version ? 'bg-green text-white' : 'bg-amber-100 text-amber-900'}`}
        >
          {v}
        </span>
        <span className="text-[12.5px] text-ink2">{about.filter(Boolean).join(' · ')}</span>
      </div>
      {prompt === undefined ? null : (
        <Fold title={`${w.promptAsked} · ${v}`}>
          <pre className="m-0 whitespace-pre-wrap break-words font-mono text-[12px] leading-relaxed">
            {prompt}
          </pre>
        </Fold>
      )}
      {children}
    </section>
  );
}

function Answer({ a, w }: { a: ResearchAnswer; w: ReviewWords }) {
  const miles = (n: number | null) => (n === null ? '' : ` · ${n} mi`);
  const tiers = factTiers(a);
  return (
    <>
      {a.narrative_angle ? (
        <p className="mt-2.5 mb-0 border-line border-t pt-2 text-[14px]">{a.narrative_angle}</p>
      ) : null}
      {a.sits ? <p className="mt-1.5 mb-0 text-[13px] text-ink2">{a.sits}</p> : null}
      <div className="mt-1 text-[12.5px] text-ink2">
        {a.community_site ? (
          <>
            {w.ownSite}
            <Source of={a.community_site} />
          </>
        ) : (
          w.noOwnSite
        )}
      </div>
      {a.age ? (
        <div className="mt-1 text-[12.5px]">
          {a.age.min}+ · “{a.age.rule}”
          <Source of={a.age.source} />
        </div>
      ) : null}
      <div className="mt-3 grid items-start gap-x-5 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
        {(['perk', 'heads_up', 'know'] as const).map((tier) => (
          <Column
            key={tier}
            title={`${{ perk: w.factsPerk, know: w.factsKnow, heads_up: w.factsHeadsUp }[tier]} · ${tiers[tier].length}`}
          >
            {tiers[tier].map((f) => (
              <Entry key={f.line} name={f.line} says={f.why} source={f.source} />
            ))}
          </Column>
        ))}
      </div>
      <div className="mt-3 mb-1 font-semibold text-[13px]">
        {w.filmPlaces} · {a.pois.length}
      </div>
      <div className="grid gap-x-5 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
        {a.pois.map((p) => (
          <Entry
            key={p.name}
            name={p.name}
            after={`${p.bucket.replace(/_/g, ' ')}${miles(p.approx_miles)}`}
            says={p.why}
            source={p.source}
          />
        ))}
      </div>
      {a.around.length > 0 ? (
        <Fold title={`${w.pagePlaces} · ${a.around.length}`}>
          <div className="grid gap-x-5 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {a.around.map((p) => (
              <Entry
                key={p.name}
                name={p.name}
                after={miles(p.approx_miles).slice(3)}
                says={p.highlight}
              />
            ))}
          </div>
        </Fold>
      ) : null}
      {a.farther.length > 0 ? (
        <Fold title={`${w.fartherPlaces} · ${a.farther.length}`}>
          <div className="grid gap-x-5 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {a.farther.map((p) => (
              <Entry
                key={p.name}
                name={p.name}
                after={miles(p.approx_miles).slice(3)}
                says={p.what}
              />
            ))}
          </div>
        </Fold>
      ) : null}
      {a.buckets_deliberately_skipped.length > 0 ? (
        <Fold title={`${w.kindsSkipped} · ${a.buckets_deliberately_skipped.length}`}>
          <div className="space-y-1.5">
            {a.buckets_deliberately_skipped.map((s) => (
              <Entry key={s.bucket + s.why} name={s.bucket.replace(/_/g, ' ')} says={s.why} />
            ))}
          </div>
        </Fold>
      ) : null}
    </>
  );
}

function Column({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1 font-semibold text-[13px]">{title}</div>
      <div className="space-y-1.5">{children}</div>
    </div>
  );
}

export function Entry({
  name,
  after,
  says,
  source,
}: { name: string; after?: string; says: string; source?: string }) {
  return (
    <div className="text-[13px] leading-snug">
      <span className="font-semibold">{name}</span>
      {after ? <span className="text-ink2"> · {after}</span> : null}
      <span className="block text-[12.5px] text-ink2">
        {says}
        {source ? <Source of={source} /> : null}
      </span>
    </div>
  );
}

export function Fold({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="mt-2.5 border-line border-t pt-2">
      <summary className="cursor-pointer text-[13px] text-green">{title}</summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}
