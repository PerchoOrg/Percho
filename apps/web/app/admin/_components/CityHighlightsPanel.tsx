'use client';

/**
 * A city's highlights, each against the photos it has (phase849).
 *
 * The city film is written from these: research finds them, the fetch steps
 * gather their photos, `profile` checks each fact on its page, and the script
 * may put a line over a highlight only once it is ready. This is where a thin
 * city shows before a script is asked for — Roswell's first film was written
 * from 18 places and 74 usable photos, and nothing on the page said so.
 */

import type { HighlightCoverage } from '@/lib/cities/highlights';
import { useCallback, useEffect, useState } from 'react';

interface Answer {
  factsChecked: boolean;
  highlights: HighlightCoverage[];
  others: Array<{ name: string; photos: number; usable: number }>;
  photos: { total: number; usable: number };
}

const SOURCE_LABEL: Record<string, string> = {
  google_places: 'Google',
  city_site: 'city site',
  wikimedia_commons: 'Commons',
  community_site: 'FMLS',
  school_site: 'school site',
};

export function CityHighlightsPanel({ cityId, runId }: { cityId: string; runId?: string }) {
  const [answer, setAnswer] = useState<Answer | null>(null);
  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/city-tour/${cityId}/highlights`);
    if (res.ok) setAnswer((await res.json()) as Answer);
  }, [cityId]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new run is a new set of highlights
  useEffect(() => {
    void load();
    // The fetch steps and the tagger fill this in over minutes.
    const t = setInterval(() => void load(), 30_000);
    return () => clearInterval(t);
  }, [load, runId]);

  if (!answer || answer.highlights.length === 0) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-4 text-ink2 text-sm">
        <span className="font-semibold text-ink">Highlights</span> — none yet. Run Research and
        Resolve: they find the places this city is known by.
      </section>
    );
  }

  const ready = answer.highlights.filter((h) => h.ready).length;
  const chapters = [...new Set(answer.highlights.map((h) => h.chapter))];
  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="font-semibold text-ink text-lg">Highlights</div>
        <div className="text-ink2 text-xs">
          {`${ready} of ${answer.highlights.length} ready for the film · ${answer.photos.usable} usable of ${answer.photos.total} photos`}
          {answer.factsChecked ? '' : ' · facts not checked yet (Profile)'}
        </div>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="text-ink2">
            <tr>
              <th className="py-1 pr-3 font-medium">Chapter</th>
              <th className="py-1 pr-3 font-medium">Place</th>
              <th className="py-1 pr-3 font-medium">What the film may say</th>
              <th className="py-1 pr-3 font-medium">Photos</th>
              <th className="py-1 font-medium">State</th>
            </tr>
          </thead>
          <tbody>
            {chapters.flatMap((chapter) =>
              answer.highlights
                .filter((h) => h.chapter === chapter)
                .map((h, i) => (
                  <tr key={`${chapter}-${h.name}`} className="border-line border-t align-top">
                    <td className="py-1.5 pr-3 text-ink2">{i === 0 ? chapter : ''}</td>
                    <td className="py-1.5 pr-3 font-medium text-ink">{h.name}</td>
                    <td className="max-w-md py-1.5 pr-3 text-ink2">
                      {h.fact}
                      {answer.factsChecked ? (
                        <span className={h.verified ? ' text-emerald-700' : ' text-amber-700'}>
                          {h.verified ? ' · on its page' : ' · not on its page'}
                        </span>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap py-1.5 pr-3 text-ink2">
                      <span className="font-medium text-ink">{h.usable}</span>
                      {` usable of ${h.photos}`}
                      <div className="text-[11px]">
                        {Object.entries(h.sources)
                          .map(([source, n]) => `${SOURCE_LABEL[source] ?? source} ${n}`)
                          .join(' · ')}
                      </div>
                    </td>
                    <td className="py-1.5">
                      {h.ready && !h.missing ? (
                        <span className="text-emerald-700">ready</span>
                      ) : (
                        <span className={h.ready ? 'text-amber-700' : 'text-red-700'}>
                          {h.missing}
                        </span>
                      )}
                    </td>
                  </tr>
                )),
            )}
          </tbody>
        </table>
      </div>
      {answer.others.length > 0 ? (
        <p className="mt-3 text-ink2 text-xs">
          Also held:{' '}
          {answer.others.map((o) => `${o.name} (${o.usable} usable of ${o.photos})`).join(' · ')}
        </p>
      ) : null}
    </section>
  );
}
