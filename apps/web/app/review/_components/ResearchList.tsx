/**
 * The communities researched and waiting for a board (phase1297): the prompt
 * each was asked with, its version, and what came back. Nothing here is
 * answered; it is read before the boards are made.
 */
import { RESEARCH_VERSIONS } from '@/lib/ai/research-versions';
import { type QueueParams, citiesAmong, queueHref } from '@/lib/review/queue-view';
import type { ResearchAnswer, ResearchDetail, Researched } from '@/lib/review/research';
import Link from 'next/link';
import type { ReviewWords } from '../words';
import { Source } from './BoardFactsList';
import { QueueFind } from './QueueFind';

const NEWEST_FIRST = [...RESEARCH_VERSIONS].reverse();
export const versionOf = (key: string) => RESEARCH_VERSIONS.find((r) => r.key === key);

/** Which version to keep to, what each changed, and the city, name and order. */
export function ResearchHead({
  params,
  all,
  w,
}: { params: QueueParams; all: Researched[]; w: ReviewWords }) {
  const count = (key: string) => all.filter((r) => r.key === key).length;
  const chip = (on: boolean) =>
    `whitespace-nowrap rounded-full border px-3 py-1 text-[13px] ${
      on ? 'border-green bg-green text-white' : 'border-line bg-surface hover:border-green'
    }`;
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <Link href={queueHref(params, { v: undefined })} className={chip(!params.v)}>
          {w.all(all.length)}
        </Link>
        {NEWEST_FIRST.filter((r) => count(r.key) > 0 || r.v === params.v).map((r) => (
          <Link key={r.v} href={queueHref(params, { v: r.v })} className={chip(params.v === r.v)}>
            v{r.v} · {count(r.key)}
          </Link>
        ))}
        <QueueFind
          key={`${params.q}|${params.name ?? ''}`}
          params={params}
          cities={citiesAmong(all.filter((r) => !params.v || versionOf(r.key)?.v === params.v))}
        />
        <Link
          href={queueHref(params, { sort: params.sort === 'new' ? 'old' : 'new' })}
          className="ml-auto whitespace-nowrap text-[13px] text-green underline"
        >
          {params.sort === 'new' ? w.newestFirst : w.oldestFirst}
        </Link>
      </div>
      <details className="mb-3 rounded-[10px] border border-line bg-surface px-3 py-2 text-[13px]">
        <summary className="cursor-pointer font-semibold">{w.promptVersions}</summary>
        <div className="mt-2 space-y-1.5">
          {NEWEST_FIRST.map((r) => (
            <div key={r.v} className="flex gap-3">
              <span className="w-8 shrink-0 font-semibold">v{r.v}</span>
              <span className="w-[78px] shrink-0 text-ink2">{r.since}</span>
              <span>
                {w.promptChange(r)}
                <span className="text-ink2"> · {w.nWaiting(count(r.key))}</span>
              </span>
            </div>
          ))}
        </div>
      </details>
    </>
  );
}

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
    const v = versionOf(it.key);
    return (
      <section key={it.id} className="mb-3 rounded-[10px] border border-line bg-surface p-3">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold text-[16px]">{it.name}</span>
          <span className="rounded-full bg-green px-2 font-semibold text-[12px] text-white">
            {v ? `v${v.v}` : w.noVersion}
          </span>
          <span className="text-[12.5px] text-ink2">
            {[it.city, d?.model, `${w.stamp(it.since)} (${w.ago(it.since, now)})`]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
        {d ? (
          <>
            <Fold title={`${w.promptAsked} · ${v ? `v${v.v}` : w.noVersion}`}>
              <pre className="m-0 whitespace-pre-wrap break-words font-mono text-[12px] leading-relaxed">
                {d.prompt}
              </pre>
            </Fold>
            <Answer a={d.answer} w={w} />
          </>
        ) : null}
      </section>
    );
  });
}

function Answer({ a, w }: { a: ResearchAnswer; w: ReviewWords }) {
  const miles = (n: number | null) => (n === null ? '' : ` · ${n} mi`);
  return (
    <>
      {a.narrative_angle ? (
        <p className="mt-2.5 mb-0 border-line border-t pt-2 text-[14px]">{a.narrative_angle}</p>
      ) : null}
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
      <div className="mt-3 grid items-start gap-x-5 gap-y-3 sm:grid-cols-2">
        {(['good', 'watch'] as const).map((side) => (
          <Column
            key={side}
            title={`${side === 'good' ? w.factsGood : w.factsWatch} · ${a[side].length}`}
          >
            {a[side].map((f) => (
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

function Entry({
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

function Fold({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="mt-2.5 border-line border-t pt-2">
      <summary className="cursor-pointer text-[13px] text-green">{title}</summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}
