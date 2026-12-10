'use client';

/**
 * What one step of a city's film read and made (phase875), drawn under the
 * pipeline strip for the chip that is chosen (phase880 — owner: 「Step input &
 * output 结合到pipeline 里」). The figures come from `cityStepIO`.
 */
import { cityStepIO } from '@/lib/cities/step-io';
import { useState } from 'react';

/** Rows shown before "show all". */
const FIRST_ROWS = 12;

export function CityStepDetail({
  step,
  label,
  stepResults,
}: {
  step: string;
  label: string;
  stepResults: unknown;
}) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const io = cityStepIO(step, stepResults);
  if (!io) {
    return <div className="text-[12px] text-muted">{label}: nothing to show for this step.</div>;
  }
  const empty = io.summary.length === 0 && io.sections.every((s) => s.rows.length === 0);

  return (
    <div className="grid gap-4 md:grid-cols-[16rem_1fr]">
      <div>
        <div className="font-medium text-ink text-xs">{label} · input</div>
        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[12px] text-ink2">
          {io.reads.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </div>
      <div>
        <div className="font-medium text-ink text-xs">{label} · output</div>
        {empty ? (
          <div className="mt-1 text-[12px] text-muted">Nothing on this run yet.</div>
        ) : (
          <>
            {io.summary.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1.5">
                {io.summary.map(([k, v]) => (
                  <span
                    key={k}
                    className={`rounded-md border px-2 py-0.5 text-[11px] ${
                      k === 'Error'
                        ? 'border-red-300 bg-red-50 text-red-700'
                        : 'border-line bg-bg text-ink'
                    }`}
                  >
                    <span className="text-ink2">{k}</span> {v}
                  </span>
                ))}
              </div>
            )}
            {io.sections
              .filter((s) => s.rows.length > 0)
              .map((s) => {
                const key = `${step}:${s.title}`;
                const rows = open[key] ? s.rows : s.rows.slice(0, FIRST_ROWS);
                return (
                  <div key={s.title} className="mt-3">
                    <div className="font-medium text-[12px] text-ink">
                      {s.title} <span className="text-ink2">({s.rows.length})</span>
                    </div>
                    <ul className="mt-1 divide-y divide-line rounded-lg border border-line bg-bg">
                      {rows.map((r, i) => (
                        <li
                          key={`${r.title}-${i}`}
                          className={`px-2.5 py-1.5 text-[12px] ${
                            r.tone === 'bad'
                              ? 'text-red-700'
                              : r.tone === 'muted'
                                ? 'text-ink2'
                                : 'text-ink'
                          }`}
                        >
                          <span className="font-medium">{r.title}</span>
                          {r.text && <span className="text-ink2"> — {r.text}</span>}
                          {r.note && <span className="text-[11px] text-muted"> · {r.note}</span>}
                          {r.href && (
                            <a
                              href={r.href}
                              target="_blank"
                              rel="noreferrer"
                              className="ml-1 text-[11px] text-ink2 underline"
                            >
                              source
                            </a>
                          )}
                        </li>
                      ))}
                    </ul>
                    {s.rows.length > FIRST_ROWS && (
                      <button
                        type="button"
                        onClick={() => setOpen((o) => ({ ...o, [key]: !o[key] }))}
                        className="mt-1 text-[11px] text-ink2 underline"
                      >
                        {open[key] ? 'show fewer' : `show all ${s.rows.length}`}
                      </button>
                    )}
                  </div>
                );
              })}
          </>
        )}
      </div>
    </div>
  );
}
