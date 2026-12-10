'use client';

/**
 * What each step of a city's film read and made (phase875) — owner
 * 2026-12-10: 「把每一步的input and output的显示出来」. The figures come from
 * `cityStepIO`; this only draws them.
 */
import { cityStepIO } from '@/lib/cities/step-io';
import { useState } from 'react';

/** Rows shown before "show all". */
const FIRST_ROWS = 12;

export function CityStepDetail({
  steps,
  stepResults,
}: {
  steps: ReadonlyArray<{ name: string; label: string }>;
  stepResults: unknown;
}) {
  const [step, setStep] = useState(steps[0]?.name ?? 'research');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const io = cityStepIO(step, stepResults);
  const empty = !io || (io.summary.length === 0 && io.sections.every((s) => s.rows.length === 0));

  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <div className="font-semibold text-ink text-lg">Step input &amp; output</div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {steps.map((s, i) => (
          <button
            key={s.name}
            type="button"
            onClick={() => setStep(s.name)}
            className={`rounded-md border px-2 py-0.5 text-[11px] ${
              s.name === step
                ? 'border-ink bg-ink text-white'
                : 'border-line bg-bg text-ink hover:border-ink2'
            }`}
          >
            {`${i + 1} · ${s.label}`}
          </button>
        ))}
      </div>

      {io && (
        <div className="mt-4 grid gap-4 md:grid-cols-[16rem_1fr]">
          <div>
            <div className="font-medium text-ink text-xs">Input</div>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[12px] text-ink2">
              {io.reads.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
          <div>
            <div className="font-medium text-ink text-xs">Output</div>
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
                              {r.note && (
                                <span className="text-[11px] text-muted"> · {r.note}</span>
                              )}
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
      )}
    </section>
  );
}
