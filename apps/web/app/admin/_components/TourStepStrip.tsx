'use client';

/**
 * TourStepStrip — the whole pipeline as one row of chips.
 *
 * Owner 2026-08-19: "on top of the top show the progress of few steps that we
 * can manually click, which can also be automated later, so the idea is
 * instead of going to step by step section, lets use one big table to manage
 * and display everything."
 *
 * What this replaces was five stacked accordion panels, each with its own
 * result dump — about two screens of chrome above the table that is the actual
 * workspace. The steps are still individually runnable (that is the point of
 * the chips), but they are now a status bar, not the page.
 *
 * Each step's detailed output has NOT been deleted; it moved behind the single
 * "Step details" disclosure that `CommunityTourSection` renders under the
 * table. Losing the research candidates or the shot-list plan would make
 * several classes of bug invisible again.
 *
 * "Automated later" is why AUTOMATABLE_STEPS is exported as data rather than
 * being inlined into the Run button: a scheduler needs the same list, and the
 * list is exactly "everything before the review gate".
 */

import { AlertCircle, Check, Loader2, Play } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';

export type StepName =
  | 'research'
  | 'resolve'
  | 'photos'
  // Photos from the community's own website. Community tour only — a home
  // already has its photos.
  | 'ingest'
  // Also the HOME tour's first step, where it is the only fetch there is: a
  // community FETCHES photos and then tags them, a home arrives with them
  // (apps/web/lib/poi/listing-tour-steps/tag.ts). On the community tour it
  // also runs the initial filter — see `tour-steps/tag.ts`.
  | 'tag'
  | 'plan'
  | 'generate'
  | 'assemble'
  // The two steps that run on the Mac, not in a request (phase614): the page
  // leaves them in a queue the Mac polls — see `lib/worker-hub/mac-steps.ts`.
  | 'listings'
  | 'explore'
  // More Mac steps (phase843). A community's: the schools' own sites, and the
  // places for the page after the film. A city's: its profile and its script.
  | 'schools'
  | 'around'
  | 'profile'
  | 'script'
  // A city's Wikimedia Commons photos (phase849).
  | 'commons'
  // A city film's direction, set before anything is fetched (phase854).
  | 'story'
  // A city's whole film, queued on the Mac as one command (phase861).
  | 'film'
  // The direction's wanted pictures, and the copies' fingerprints (phase859).
  | 'shots'
  | 'fingerprint'
  // A city's page beside its film (phase863).
  | 'page';

/** `review` is the human gate — it has no server step, so it never runs. */
export type StripStep =
  // A city's first two, in the strip since phase880; a community's sit in
  // the header.
  | 'research'
  | 'resolve'
  | 'photos'
  | 'ingest'
  | 'listings'
  | 'schools'
  | 'commons'
  | 'tag'
  | 'around'
  | 'review'
  | 'profile'
  | 'story'
  | 'shots'
  | 'fingerprint'
  | 'page'
  | 'script'
  | 'plan'
  | 'generate'
  | 'explore'
  | 'assemble';

export interface StepSpec {
  name: StripStep;
  label: string;
  /** One line, shown under the chip. Keep it to what the step DOES. */
  hint: string;
  /**
   * What the chip says while the work is happening elsewhere.
   *
   * Defaults to "rendering…", which was hardcoded here and is true of exactly
   * two steps. Tagging and planning also hand off to the worker, and both
   * showed "rendering…" while doing neither (owner 2026-08-21: "3 · Plan
   * rendering… - it should show planning right?"). A generic component should
   * not be guessing at what its caller's steps do.
   */
  waitingHint?: string;
}

/**
 * The production line, starting at the photos.
 *
 * Research and Resolve are NOT here — they moved into `TourHeader` beside the
 * community facts (owner 2026-08-19: "you can move 1) and 2) to this area…
 * then next section starts with fetch and tag, review, plan, render, and
 * assembly"). They belong there: both answer "which places does this community
 * have", and neither is touched again once it has run.
 *
 * `review` is a chip with no Run button. Making the gate a visible stage is
 * the point — it is a stage of the work, not an absence of one.
 */
const TOUR_STEPS: StepSpec[] = [
  { name: 'photos', label: 'Fetch POIs', hint: 'Places photos for each POI' },
  {
    name: 'ingest',
    label: 'Fetch Sites',
    hint: 'the community site + ticked pages',
    waitingHint: 'reading pages…',
  },
  {
    // Photos of the community's own amenities out of the FMLS galleries of
    // homes for sale there — the fallback when its own places have nothing
    // (owner 2026-12-03). Runs on the Mac, which holds the feed's token.
    name: 'listings',
    label: 'FMLS Photos',
    hint: 'amenity shots from homes for sale there',
    waitingHint: 'waiting for the Mac…',
  },
  {
    // A school Google has no photo of gets its own website's (phase837).
    name: 'schools',
    label: 'School Sites',
    hint: 'photos for schools Google has none of',
    waitingHint: 'waiting for the Mac…',
  },
  {
    name: 'tag',
    label: 'Tag & Filter',
    // One chip since 2026-08-23 (owner: "tag and filtering can be combined").
    // Filtering an untagged photo is meaningless, so a separate Filter button
    // could only refuse until Tag was done — which is not a step, it is a
    // dependency wearing a button.
    hint: 'describe each photo, drop what cannot be used',
    waitingHint: 'tagging…',
  },
  {
    // Copies of one picture, found by its fingerprint (phase860). Plan runs it
    // first from the Mac; the chip is for a plan run from this page.
    name: 'fingerprint',
    label: 'Fingerprint',
    hint: 'finds copies of one picture',
    waitingHint: 'waiting for the Mac…',
  },
  {
    // The places listed on the page after the film, one sentence each.
    name: 'around',
    label: 'Highlights',
    hint: 'the places for the page after the film',
    waitingHint: 'waiting for the Mac…',
  },
  // Optional since the rules do the filtering (phase825–840): Plan runs
  // without it. Still a stage — a rejection here keeps a photo out for good.
  { name: 'review', label: 'Review', hint: 'optional — reject in the table' },
  { name: 'plan', label: 'Plan', hint: 'shot list from what survived' },
  { name: 'generate', label: 'Render', hint: 'a clip for every shot' },
  {
    // The community's page in the app: values, highway, safety, profile, cover,
    // then the audit that must pass before a film is cut. About ten minutes,
    // on the Mac (it writes the checkout's data files).
    name: 'explore',
    label: 'Explore Page',
    hint: "the community's page — about 10 min",
    waitingHint: 'waiting for the Mac…',
  },
  { name: 'assemble', label: 'Assemble', hint: 'stitch the film' },
];

/**
 * The steps a machine may run unattended.
 *
 * Everything up to the owner's photo review, and nothing after it — the gate
 * is written by `runFilter`, which `tag` calls once it has attempted every
 * photo (`tour-steps/tag.ts`).
 *
 * `ingest` and `tag` can both stop short on their time budget and ask to be
 * clicked again. A `tag` that ran out of clock does NOT filter and does NOT
 * open the gate, so a half-finished chain leaves the review closed rather than
 * opening it on a set nothing has looked at.
 */
export const AUTOMATABLE_STEPS: StepName[] = ['research', 'resolve', 'photos', 'ingest', 'tag'];

/**
 * A city film's line (phase849): its highlights' photos from every source,
 * then the profile and the script a person used to write (phase843), then
 * the cut. Research and Resolve — the highlights themselves — are in the
 * header. Everything past Fetch POIs up to Script runs on the Mac.
 */
const CITY_STEPS: Partial<Record<StripStep, StepSpec>> = {
  research: {
    name: 'research',
    label: 'Research',
    hint: 'places, neighbourhoods, how it differs',
    waitingHint: 'waiting for the Mac…',
  },
  resolve: { name: 'resolve', label: 'Resolve', hint: 'each place on the map' },
  // Three chips are two steps each since phase886: the runner runs the parts
  // one after the other (`CITY_STEP_PARTS`).
  photos: {
    name: 'photos',
    label: 'Place Photos',
    hint: "Google's and Wikimedia Commons' photos of each place",
    waitingHint: 'waiting for the Mac…',
  },
  ingest: {
    name: 'ingest',
    label: 'Site Photos',
    hint: "the city's own sites, and each school's",
    waitingHint: 'waiting for the Mac…',
  },
  tag: {
    name: 'tag',
    label: 'Tag & Dedupe',
    hint: 'describe each photo, drop what cannot be used, find copies',
    waitingHint: 'waiting for the Mac…',
  },
  listings: {
    name: 'listings',
    label: 'Homes',
    hint: 'neighbourhood shots from FMLS galleries',
    waitingHint: 'waiting for the Mac…',
  },
  page: {
    name: 'page',
    label: 'City Page',
    hint: 'schools, hazards, everyday places, places after the film',
    waitingHint: 'waiting for the Mac…',
  },
  shots: {
    name: 'shots',
    label: 'Pictures',
    hint: 'what research said the camera should show, searched',
    waitingHint: 'waiting for the Mac…',
  },
  profile: {
    name: 'profile',
    label: 'Profile',
    hint: 'census figures, drive times, rankings — each on its page',
    waitingHint: 'waiting for the Mac…',
  },
  story: {
    name: 'story',
    label: 'Story',
    hint: 'the direction: hook, beats, highlights, pictures',
    waitingHint: 'waiting for the Mac…',
  },
  script: {
    name: 'script',
    label: 'Script',
    hint: "the film's lines, each over its place's photos",
    waitingHint: 'waiting for the Mac…',
  },
};
// The figures are checked and the direction set before anything is fetched
// (phase854): the story says which places and pictures the fetch is for.
// Research first since phase875: everything after it stands on it.
// No Review chip (phase886): the film runs from the tags to the script; a
// photo is still rejected in the table.
const CITY_ORDER: StripStep[] = [
  'research',
  'resolve',
  'profile',
  // The places' photos before the film is written (phase892); research sets
  // the telling, so no Story chip (phase896). A whole-film run tags again
  // after Pictures.
  'photos',
  'ingest',
  'listings',
  'tag',
  'shots',
  'script',
  'plan',
  'generate',
  'assemble',
  'page',
];
export const CITY_TOUR_STEPS: StepSpec[] = CITY_ORDER.flatMap(
  (name) => CITY_STEPS[name] ?? TOUR_STEPS.find((s) => s.name === name) ?? [],
);
/**
 * A city's whole film runs on the Mac as one queued command (phase861): the
 * button leaves `film` in the queue, and each chip lights as its step lands
 * on the run.
 */
export const CITY_AUTOMATABLE_STEPS: StepName[] = ['film'];

/**
 * `running` is the REQUEST in flight. `waiting` is the request finished and the
 * work still happening somewhere else.
 *
 * Assemble and Render both hand off to the render worker and return
 * immediately, so a state derived from "did the step write a result" turns
 * green while the film is still encoding — owner 2026-08-20: "I clicked rerun
 * of assembly, the video is not yet ready, the 5 · Assemble is green, that is
 * not right." Green now means the artefact exists, not that the button worked.
 */
export type StepState = 'idle' | 'running' | 'waiting' | 'done' | 'failed';

export function TourStepStrip({
  steps = TOUR_STEPS,
  stateOf,
  noteOf,
  running,
  awaitingReview,
  onRun,
  onRunAutomated,
  automatedHint = 'Runs research → resolve → fetch → ingest → tag & filter, then stops for your review',
  error,
  selected,
  onSelect,
  detail,
}: {
  steps?: StepSpec[];
  stateOf: (s: StripStep) => StepState;
  /** Live detail for a step — "rendering 12/39", "encoding". Optional. */
  noteOf?: (s: StripStep) => string | undefined;
  running: StepName | null;
  /** True once filtering has finished and `plan` has not run. */
  awaitingReview: boolean;
  onRun: (s: StepName) => void;
  onRunAutomated: () => void;
  /** What the automated button will do. Differs per pipeline; the strip does
   *  not know which steps its caller considers automatable. */
  automatedHint?: string;
  error?: string | null;
  /**
   * A city's strip (phase880 — owner: 「Step input & output 结合到pipeline
   * 里」): a chip clicked is chosen, and `detail` — what that step read and
   * made — is drawn under the chips.
   */
  selected?: StripStep;
  onSelect?: (s: StripStep) => void;
  detail?: ReactNode;
}) {
  // Seconds since the current step started. A step can run for minutes and the
  // page gives no other sign of life; a ticking number is the difference
  // between "working" and "hung".
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!running) {
      setElapsed(0);
      return;
    }
    const started = Date.now();
    const t = setInterval(() => setElapsed(Math.round((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(t);
  }, [running]);
  const elapsedLabel = elapsed > 2 ? ` ${elapsed}s` : '';

  // Nothing may be started while something is running — including a step this
  // tab did not start. Two steps writing one run's step_results is how a result
  // gets rolled back to a stale snapshot.
  const anyRunning = !!running || steps.some((s) => stateOf(s.name) === 'running');

  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="font-semibold text-ink text-lg">Pipeline</div>
        <button
          type="button"
          onClick={onRunAutomated}
          disabled={anyRunning}
          className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-bg px-3 py-1.5 text-ink text-xs hover:border-ink2 disabled:cursor-not-allowed disabled:text-muted"
          title={automatedHint}
        >
          <Play size={13} aria-hidden />
          Run automated steps
        </button>
      </div>

      <ol className="mt-3 flex flex-wrap items-stretch gap-2">
        {steps.map((s, i) => {
          const state = stateOf(s.name);
          // Either this tab's click or the SERVER's claim on the run — a reload
          // keeps the second (owner 2026-08-23: "the status should not be gone
          // after page refreshing").
          const isRunning = running === s.name || state === 'running';
          // The Review chip highlights while it is the thing blocking, so the
          // stop reads as a stage of the work rather than an absence of one.
          const gated = s.name === 'review' && awaitingReview;
          const runnable = s.name !== 'review';
          return (
            <li key={s.name} className="flex items-stretch gap-2">
              {i > 0 && <span className="self-center text-ink2/40">→</span>}
              <div
                className={`min-w-[9.5rem] rounded-xl border px-3 py-2 ${
                  selected === s.name ? 'outline outline-2 outline-offset-1 outline-ink ' : ''
                }${
                  isRunning
                    ? 'border-ink/40 bg-ink/5 ring-1 ring-ink/20'
                    : gated
                      ? 'border-amber-500/50 bg-amber-500/10'
                      : state === 'done'
                        ? 'border-emerald-600/30 bg-emerald-600/5'
                        : state === 'failed'
                          ? 'border-red-400/50 bg-red-50'
                          : state === 'waiting'
                            ? 'border-amber-400/60 bg-amber-50'
                            : 'border-line bg-bg'
                }`}
              >
                {onSelect ? (
                  <button
                    type="button"
                    onClick={() => onSelect(s.name)}
                    className="flex items-center gap-1.5 text-left hover:underline"
                    title="Show what this step read and made"
                  >
                    <StateIcon state={isRunning ? 'running' : state} />
                    <span className="font-medium text-ink text-xs">{`${i + 1} · ${s.label}`}</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <StateIcon state={isRunning ? 'running' : state} />
                    <span className="font-medium text-ink text-xs">{`${i + 1} · ${s.label}`}</span>
                  </div>
                )}
                <div className="mt-0.5 text-[11px] text-ink2">
                  {/* Plan and Assemble run for a minute or more. A 12px spinner
                      on its own does not read as "this is working" (owner
                      2026-08-20: "while waiting, it should show running
                      status"), so the whole chip says so. */}
                  {isRunning ? (
                    // This tab's own ticker while it owns the click — it
                    // moves every second. For a step found running on load the
                    // caller times it from the server's `started_at` instead,
                    // which is the only clock that survives a reload.
                    <span className="font-medium text-ink">
                      {running === s.name
                        ? `running…${elapsedLabel}`
                        : (noteOf?.(s.name) ?? 'running…')}
                    </span>
                  ) : state === 'waiting' ? (
                    <span className="font-medium text-amber-700">
                      {noteOf?.(s.name) ?? s.waitingHint ?? 'rendering…'}
                    </span>
                  ) : gated ? (
                    'waiting on you'
                  ) : (
                    (noteOf?.(s.name) ?? s.hint)
                  )}
                </div>
                {runnable ? (
                  <button
                    type="button"
                    onClick={() => onRun(s.name as StepName)}
                    disabled={anyRunning}
                    className="mt-1.5 inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-0.5 text-[11px] text-ink hover:border-ink2 disabled:cursor-not-allowed disabled:text-muted"
                  >
                    {isRunning ? (
                      <Loader2 size={10} className="animate-spin" aria-hidden />
                    ) : (
                      <Play size={10} aria-hidden />
                    )}
                    {isRunning ? 'Running…' : state === 'done' ? 'Re-run' : 'Run'}
                  </button>
                ) : (
                  <div className="mt-1.5 h-[19px] text-[11px] text-ink2/70">
                    {state === 'done'
                      ? 'done'
                      : state === 'waiting'
                        ? 'in progress'
                        : gated
                          ? 'in the table below'
                          : '—'}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {detail ? <div className="mt-4 border-line border-t pt-4">{detail}</div> : null}

      {awaitingReview && (
        <div className="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-ink text-xs">
          <span className="font-medium">Your review.</span> Go through the approved AND rejected
          photos in the table below, then run{' '}
          {/* Derived, not typed. The hardcoded "4 · Plan Shots" outlived the
              renumbering that moved Research and Resolve into the header, and
              pointed at a step that no longer exists (owner 2026-08-20). */}
          <span className="font-medium">{planStepLabel(steps)}</span>. Nothing is planned or
          rendered until you do.
        </div>
      )}

      {error && (
        <div className="mt-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-red-700 text-xs">
          {error}
        </div>
      )}
    </section>
  );
}

/** "3 · Plan", from the strip itself, so the banner cannot drift from it. */
function planStepLabel(steps: StepSpec[]): string {
  const i = steps.findIndex((s) => s.name === 'plan');
  return i === -1 ? 'Plan' : `${i + 1} · ${steps[i]!.label}`;
}

function StateIcon({ state }: { state: StepState }) {
  if (state === 'running') return <Loader2 size={12} className="animate-spin text-ink2" />;
  // Spinning too, but amber: the worker has it, and it is not done.
  if (state === 'waiting') return <Loader2 size={12} className="animate-spin text-amber-600" />;
  if (state === 'done') return <Check size={12} className="text-emerald-600" />;
  if (state === 'failed') return <AlertCircle size={12} className="text-red-600" />;
  return <span className="inline-block h-3 w-3 rounded-full border border-ink2/30" />;
}
