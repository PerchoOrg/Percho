'use client';

/**
 * CommunityTourSection — page-level assembly for the Community Tour admin.
 *
 * Layout, owner 2026-08-19: "on top show community information on the left,
 * and show latest generated video on the right, then show a big photo table,
 * on top of the top show the progress of few steps that we can manually
 * click… instead of going to step by step section, lets use one big table to
 * manage and display everything."
 *
 *   TourHeader      facts + Research/Resolve (left), latest cut (right)
 *   TourStepStrip   Fetch & Tag → Review → Plan → Render → Assemble
 *   PhotoSourcePanel
 *   PhotoTable      OPEN, full width, EVERY fetched photo — the workspace
 *
 * What this replaced: a full-width video, five stacked accordion step panels
 * with their result dumps, and the photo table shut behind a `<details>`. The
 * one surface an admin works in was the only thing below the fold and closed.
 *
 * The step-details disclosure went too (owner 2026-08-19). What each step read
 * and made came back under the strip, one chosen chip at a time — a city's in
 * phase880, a community's in phase1183 (owner 2026-12-23: 「admin communities
 * 也要像city一样 每一步骤可以点击看input and output」).
 */

import { cityStepIO } from '@/lib/cities/step-io';
import { type RejectedHere, communityStepIO } from '@/lib/communities/step-io';
import {
  type MacStep,
  type MacStepStatus,
  macStepState,
  runsOnMac,
} from '@/lib/worker-hub/mac-steps';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CityHighlightsPanel } from './CityHighlightsPanel';
import { type BgmChoiceView, NarrationPanel, type NarrationSegmentView } from './NarrationPanel';
import { PhotoSourcePanel } from './PhotoSourcePanel';
import type { ClipStatus, PhotoRow } from './PhotoTable';
import { PhotoTable } from './PhotoTable';
import { StepDetail } from './StepDetail';
import { TourHeader } from './TourHeader';
import {
  AUTOMATABLE_STEPS,
  CITY_AUTOMATABLE_STEPS,
  CITY_TOUR_STEPS,
  type StepName,
  type StepState,
  type StripStep,
  TOUR_STEPS,
  TourStepStrip,
} from './TourStepStrip';

interface ClipRow {
  photo_id: string;
  poi_id: string;
  photo_url: string;
  ai_tags: unknown;
  recommended: boolean;
  clip: ClipStatus | null;
  depthflow_clip: ClipStatus | null;
  kenburns_clip: ClipStatus | null;
}

interface PlanShot {
  photo_id: string;
  sort_order?: number;
  engine: string;
  move?: string | null;
  duration_s: number;
  ai_generated?: boolean;
  prompt?: string | null;
}

interface AssemblyStatus {
  id: string;
  run_id: string | null;
  status: string;
  cf_stream_uid: string | null;
  error: string | null;
  created_at: string;
  /** Cut but not on show (phase843): the owner reviews it first. */
  off_air?: boolean;
}

interface Run {
  id: string;
  step_results: Record<string, unknown>;
  status: string;
}

export function CommunityTourSection({
  communityId,
  communityName,
  city,
  state,
  zip,
  lat,
  lng,
  kind,
  poiCount,
  storageBase,
  bucket,
  photos,
  placeNames = {},
  rejectedHere = [],
  placeKind = 'community',
}: {
  /**
   * A city film (phase318) runs the same pipeline against its own tables:
   * the city tour API, no website ingest, no voice override.
   */
  placeKind?: 'community' | 'city';
  communityId: string;
  communityName: string;
  city: string | null;
  state: string | null;
  zip: string | null;
  lat: number | null;
  lng: number | null;
  kind: string | null;
  poiCount: number;
  storageBase: string;
  bucket: string;
  photos: PhotoRow[];
  /** A community's places by poi id, for the steps that keep only the id. */
  placeNames?: Record<string, string>;
  /** A community's photos a person kept out of its film alone. */
  rejectedHere?: RejectedHere[];
}) {
  const [clipRows, setClipRows] = useState<ClipRow[]>([]);
  const inFlight = useRef(false);
  const [runs, setRuns] = useState<Run[]>([]);
  const [running, setRunning] = useState<StepName | null>(null);
  const [stepError, setStepError] = useState<string | null>(null);
  const [assemblies, setAssemblies] = useState<AssemblyStatus[]>([]);
  const router = useRouter();
  const apiBase =
    placeKind === 'city'
      ? `/api/admin/city-tour/${communityId}`
      : `/api/admin/community-tour/${communityId}`;

  const loadRuns = useCallback(async () => {
    const res = await fetch(`${apiBase}/runs`);
    if (!res.ok) return;
    const body = (await res.json()) as { runs: Run[] };
    setRuns(body.runs);
  }, [apiBase]);

  useEffect(() => {
    void loadRuns();
    // Polled, because the run is where step status now lives (see `active`
    // below). Without this a reload shows the state at mount and never moves,
    // which is the same blindness the client-only spinner had.
    const t = setInterval(() => void loadRuns(), 10_000);
    return () => clearInterval(t);
  }, [loadRuns]);

  // Assemblies, because "did the step return" and "does the film exist" are
  // different questions and the strip was answering the first one.
  const loadAssemblies = useCallback(async () => {
    const res = await fetch(`${apiBase}/assemblies`);
    if (!res.ok) return;
    setAssemblies(((await res.json()) as { assemblies: AssemblyStatus[] }).assemblies);
  }, [apiBase]);

  useEffect(() => {
    void loadAssemblies();
    // The worker takes a minute or two; without a poll the chip would sit amber
    // until something else happened to re-render the page.
    const t = setInterval(() => void loadAssemblies(), 10_000);
    return () => clearInterval(t);
  }, [loadAssemblies]);

  // The steps the Mac runs (phase614; a city's since phase843): their state is
  // the queue row's, not the run's.
  const [macSteps, setMacSteps] = useState<Partial<Record<MacStep, MacStepStatus>>>({});
  const loadMacSteps = useCallback(async () => {
    const res = await fetch(`${apiBase}/mac-step`);
    if (!res.ok) return;
    setMacSteps(
      ((await res.json()) as { steps: Partial<Record<MacStep, MacStepStatus>> }).steps ?? {},
    );
  }, [apiBase]);

  useEffect(() => {
    void loadMacSteps();
    const t = setInterval(() => void loadMacSteps(), 10_000);
    return () => clearInterval(t);
  }, [loadMacSteps]);

  const run = runs[0];
  const steps = placeKind === 'city' ? CITY_TOUR_STEPS : TOUR_STEPS;
  // The strip's chosen chip, whose input and output show under it.
  const [chosenStep, setChosenStep] = useState<StripStep>('research');

  // `research` writes under `agent_research`; every other step uses its name.
  const resultKey = (s: StepName) => (s === 'research' ? 'agent_research' : s);
  const photosResult = run?.step_results.photos as { phase?: string } | undefined;
  // The gate is written by `runFilter`, which the `tag` step calls once it has
  // attempted every photo. Still its own `step_results` key even though it no
  // longer has its own chip: the gate is a fact about the run, and reading it
  // off the thing that produced it beats inferring it from `tag`'s phase.
  const filterResult = run?.step_results.filter as { phase?: string } | undefined;

  /**
   * Clips the current plan needs, and how many are actually rendered. The fetch
   * leaves a first arrangement of its own in the same place; only a plan has
   * lines, so without them there is none (phase1192: a community whose plan was
   * refused showed Plan done and Render waiting).
   */
  const planResult = run?.step_results.photos as
    | { shots?: PlanShot[]; narration?: unknown }
    | undefined;
  const plannedShots = (planResult?.narration ? planResult.shots : undefined) ?? [];
  /** What the plan said when it refused; null once one stands. */
  const refusal = run?.step_results.plan as { error?: string; message?: string } | null | undefined;
  // READY, not merely present: the clips endpoint returns pending and failed
  // rows too, and counting those as rendered would turn Render green the
  // instant the queue was written — the same mistake as Assemble.
  const readyPhotoIds = new Set(
    clipRows
      .filter((c) => [c.clip, c.depthflow_clip, c.kenburns_clip].some((k) => k?.status === 'ready'))
      .map((c) => c.photo_id),
  );
  const shotsRendered = plannedShots.filter((sh) => readyPhotoIds.has(sh.photo_id)).length;

  /**
   * Filtering is finished and nothing has been planned over it yet.
   *
   * Planning is the only thing that can follow the review, so a shot list
   * existing IS the review having happened — which is also why `plan` no
   * longer reads a phase. `plan` writes its output back into the `photos`
   * result (it was the second half of that step once), so a phase there
   * cannot distinguish "fetched" from "planned".
   */
  // A city's film has no review stop (phase886): it runs from tags to script.
  const awaitingReview =
    placeKind === 'community' &&
    filterResult?.phase === 'review' &&
    plannedShots.length === 0 &&
    !refusal?.error;

  /** The newest assembly for the run on screen. */
  const latestAssembly = assemblies.find((a) => a.run_id === run?.id) ?? assemblies[0];

  /**
   * The step the SERVER says is running — written by the step route before it
   * calls the handler (`claimActiveStep`), cleared when the handler returns.
   *
   * `running` above is this tab's own in-flight fetch and is gone the moment
   * the page reloads; the plan step runs for minutes, so a reload mid-plan came
   * back showing the previous run's green tick (owner 2026-08-23: "the status
   * should not be gone after page refreshing, it should reflect the backend job
   * status").
   *
   * Aged out rather than trusted forever: Vercel kills a function at its
   * `maxDuration` without running the route's `finally`, so a claim can outlive
   * the work that made it. Past the cap plus a margin, the honest reading is
   * "nothing came back", not "still going".
   */
  const active = run?.step_results.active as { step?: string; started_at?: string } | null;
  const activeAgeMs =
    active?.started_at != null ? Date.now() - Date.parse(active.started_at) : null;
  const activeStale = activeAgeMs != null && activeAgeMs > ACTIVE_STALE_MS;

  /** What `pnpm tour` recorded for a Mac step on this run, wherever it ran. */
  const macRecord = (s: MacStep) =>
    run?.step_results[s === 'research' ? 'agent_research' : s] as
      | { error?: unknown; ran_at?: string }
      | undefined;

  const stateOf = (s: StripStep | StepName): StepState => {
    if (running === s) return 'running';
    if (runsOnMac(placeKind, s)) {
      return macStepState(macSteps[s as MacStep], macRecord(s as MacStep)).state;
    }
    if (active?.step === s) return activeStale ? 'failed' : 'running';

    // Both of these hand work to the render worker and return straight away,
    // so their state is the state of what the worker produced — not of the
    // request. Owner 2026-08-20: "just pulling the status and show it".
    if (s === 'assemble') {
      if (!latestAssembly) return 'idle';
      if (latestAssembly.status === 'ready') return 'done';
      if (latestAssembly.status === 'failed') return 'failed';
      return 'waiting';
    }
    if (s === 'generate') {
      if (plannedShots.length === 0) return 'idle';
      if (shotsRendered < plannedShots.length) return 'waiting';
      return 'done';
    }
    // `review` has no server step, and `plan` writes back into the photos
    // result rather than a key of its own. Both are "done" once a shot list
    // exists — planning is the only thing that can follow the review.
    if (s === 'plan' && refusal?.error) return 'failed';
    if (s === 'review' || s === 'plan') {
      return plannedShots.length > 0 ? 'done' : 'idle';
    }
    // The photos step claims itself with phase 'running' before it fetches
    // anything. A result exists, so the generic branch below would call it
    // done — green for a step that is still working, or dead.
    if (s === 'photos' && photosResult?.phase === 'running') return 'waiting';
    // Both of these stop on a clock and ask to be clicked again, so a result
    // is not the same as a finished job. Amber until the step says 'done';
    // green for a half-tagged pile is the exact lie that let a review happen
    // over photos nothing had looked at (owner 2026-08-23).
    if (s === 'ingest' || s === 'tag') {
      const r = run?.step_results[s] as { phase?: string; error?: string } | undefined;
      if (!r) return 'idle';
      if (r.error) return 'failed';
      return r.phase === 'done' ? 'done' : 'waiting';
    }
    const r = run?.step_results[resultKey(s as StepName)] as { error?: string } | undefined;
    if (!r) return 'idle';
    return r.error ? 'failed' : 'done';
  };

  // Compact one-liners for the two sourcing steps now living in the header.
  type ResearchPoi = {
    name: string;
    bucket?: string;
    why?: string;
    approx_miles?: number;
    source?: string;
  };
  const researchRaw = run?.step_results.agent_research as
    | {
        agents?: Record<
          string,
          { parsed?: { pois?: ResearchPoi[]; community_site?: string } | null }
        >;
        prompt?: string;
      }
    | undefined;
  // Both agents propose, and they overlap — dedupe by name so the panel shows
  // the candidate list rather than the same place twice.
  const researchPois = [
    ...new Map(
      Object.values(researchRaw?.agents ?? {})
        .flatMap((a) => a?.parsed?.pois ?? [])
        .map((poi) => [poi.name, poi]),
    ).values(),
  ];
  const resolveRaw = run?.step_results.resolve as
    | {
        resolved?: Array<{
          name?: string;
          bucket?: string;
          distance_m?: number | null;
          is_new?: boolean;
          in_film?: boolean;
        }>;
        dropped?: Array<{ name?: string; reason?: string }>;
      }
    | undefined;

  /**
   * Run one step. `runId` is threaded explicitly rather than read from state:
   * inside a chained loop, `runs` is a stale closure, so every step after the
   * first would create its own run and each would see an empty predecessor.
   */
  const runStep = useCallback(
    async (step: StepName, runId?: string): Promise<string | null> => {
      setRunning(step);
      setStepError(null);
      try {
        // Research is expensive and cached per-run, so it always starts a fresh
        // run — otherwise the button looks inert (owner 2026-08-16).
        let rid = runId ?? (step === 'research' ? undefined : runs[0]?.id);
        if (!rid) {
          const created = await fetch(`${apiBase}/runs`, {
            method: 'POST',
          });
          if (!created.ok) {
            setStepError('Could not create run');
            return null;
          }
          rid = ((await created.json()) as { run: { id: string } }).run.id;
        }
        // Left for the Mac rather than run in this request — it answers at
        // once, and the chip follows the queue row from there.
        if (runsOnMac(placeKind, step)) {
          const res = await fetch(`${apiBase}/mac-step`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ step, runId: rid }),
          });
          const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
          if (!res.ok) {
            setStepError(`${step}: ${body.message ?? body.error ?? `HTTP ${res.status}`}`);
            return null;
          }
          await loadMacSteps();
          return rid;
        }
        const res = await fetch(`${apiBase}/runs/${rid}/step`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          // `assemble` is two-phase server-side: without `approve` it only
          // stages the shot list and inserts nothing. The old accordion had a
          // preview panel to justify that; this UI shows the shot list in the
          // table's Plan column instead, so the staging phase is a click that
          // does nothing visible — and that is exactly what it did (owner
          // 2026-08-20: "clicked assemble, no response").
          body: JSON.stringify({ step, ...(step === 'assemble' ? { approve: true } : {}) }),
        });
        const body = (await res.json()) as {
          ok?: boolean;
          error?: string;
          message?: string;
          notReady?: number;
          result?: { error?: string; message?: string };
        };
        if (!res.ok || !body.ok) {
          setStepError(`${step}: ${body.message ?? body.error ?? `HTTP ${res.status}`}`);
          return null;
        }
        // A REFUSAL, not a failure: every handler returns `{ error, message }`
        // when its inputs are not ready ("run resolve first", "N photos are
        // still untagged"), and the route wraps that in a perfectly successful
        // HTTP 200. Nothing read it, so a refusal looked exactly like a step
        // that had run and done nothing — and `filter` now refuses on purpose,
        // to keep a half-tagged pile from reaching the review gate.
        if (body.result?.error) {
          setStepError(`${step}: ${body.result.message ?? body.result.error}`);
          return null;
        }
        if (step === 'assemble' && body.notReady) {
          // Not an error — the film still renders, just without these. Said
          // out loud because the worker skips them silently.
          setStepError(
            `${body.notReady} shot(s) have no clip in any engine and will be missing from the film — run Render first.`,
          );
        }
        return rid;
      } finally {
        setRunning(null);
        await loadRuns();
      }
    },
    [apiBase, runs, loadRuns, loadMacSteps, placeKind],
  );

  /**
   * A step left for the Mac is done when its queue row says so: the chain
   * waits for it (phase1312 — a community's research is the Mac's now, and
   * `resolve` has nothing to read until it has answered).
   */
  const macStepDone = useCallback(
    async (step: StepName): Promise<boolean> => {
      for (let i = 0; i < 180; i++) {
        await new Promise((r) => setTimeout(r, 10_000));
        const res = await fetch(`${apiBase}/mac-step`);
        if (!res.ok) continue;
        const now = ((await res.json()) as { steps: Partial<Record<MacStep, MacStepStatus>> })
          .steps?.[step as MacStep];
        if (now?.state === 'done') return true;
        if (now?.state === 'failed') {
          setStepError(`${step}: ${now.message ?? 'failed on the Mac'}`);
          return false;
        }
      }
      setStepError(`${step}: the Mac has not answered in half an hour`);
      return false;
    },
    [apiBase],
  );

  /** The automated half only — it stops at the review gate, by construction. */
  const runAutomated = useCallback(async () => {
    let rid: string | undefined;
    for (const s of placeKind === 'city' ? CITY_AUTOMATABLE_STEPS : AUTOMATABLE_STEPS) {
      const got = await runStep(s, rid);
      if (!got) return; // a failed step stops the chain; the error is on screen
      rid = got;
      // A city's one step is the whole film, with nothing after it to wait for.
      if (placeKind !== 'city' && runsOnMac(placeKind, s)) {
        if (!(await macStepDone(s))) return;
        await loadRuns();
      }
    }
  }, [runStep, placeKind, macStepDone, loadRuns]);

  const loadClips = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const res = await fetch(`${apiBase}/clips`);
      if (!res.ok) return;
      const body = (await res.json()) as { clips: ClipRow[] };
      setClipRows(body.clips);
    } catch {
      /* transient — next tick retries */
    } finally {
      inFlight.current = false;
    }
  }, [apiBase]);

  useEffect(() => {
    void loadClips();
  }, [loadClips]);

  // Merge clip status into photo rows (keyed by photo id).
  const clipById = new Map(clipRows.map((c) => [c.photo_id, c]));
  const enriched = photos.map((p) => {
    const c = clipById.get(p.id);
    if (!c) return p;
    return {
      ...p,
      recommended: c.recommended,
      clip: c.clip,
      depthflow_clip: c.depthflow_clip,
      kenburns_clip: c.kenburns_clip,
    };
  });

  /**
   * EVERY fetched photo, in the three review sections.
   *
   * A filter to the run's `resolved_poi_ids` used to hide anything belonging to
   * a POI that missed the film's 10-place budget. Once incumbency landed, the
   * three POIs this run discovered lost the budget on score — and the pipeline
   * had already fetched and tagged nine photos for them, which the table then
   * silently hid. Paying to fetch a photo and then not showing it is the one
   * thing the review gate exists to prevent (owner 2026-08-20: "just show all
   * fetched and tagged photos in 3 categories").
   *
   * The grouping does the work the filter was trying to do: approved is the
   * current cut, rejected is out, and everything else is the pile to draw from.
   */
  const visible = enriched;

  /**
   * The shot list, keyed by photo, for the table's Plan column.
   *
   * PhotoTable has always taken a `plan` prop and this surface has never
   * passed one, so the column read "—" for every row. It went unnoticed while
   * the shot list was also rendered in TourPipeline's step panel; deleting that
   * panel left the plan with nowhere to appear at all, and running Plan looked
   * like it had done nothing (owner 2026-08-20: "nothing showing in plan
   * column").
   */
  const planByPhoto = Object.fromEntries(
    plannedShots.map((sh) => [
      sh.photo_id,
      {
        sort_order: sh.sort_order ?? 0,
        engine: sh.engine,
        move: sh.move ?? '',
        duration_s: sh.duration_s,
        ai_generated: sh.ai_generated ?? false,
        prompt: sh.prompt ?? null,
      },
    ]),
  );

  /** The script and the music `plan` chose, for review before either is heard. */
  const soundtrack = run?.step_results.photos as
    | {
        narration?: {
          voice?: string;
          error?: string;
          warnings?: string[];
          segments?: NarrationSegmentView[];
        };
        bgm?: BgmChoiceView | null;
      }
    | undefined;
  const narration = soundtrack?.narration;
  const bgm = soundtrack?.bgm ?? undefined;
  // The `bgm` bucket is public, so the admin can stream the exact file the
  // render will use rather than a re-pick. `storageBase` is the project root
  // (see the page that passes it), so the full Storage path goes on here.
  const bgmUrl = bgm
    ? `${storageBase.replace(/\/$/, '')}/storage/v1/object/public/bgm/${bgm.path
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`
    : undefined;

  /** Why each photo the plan considered is NOT in the cut, keyed by photo. */
  const dropReasons = Object.fromEntries(
    (
      (run?.step_results.photos as { dropped?: Array<{ photo_id: string; reason: string }> })
        ?.dropped ?? []
    ).map((d) => [d.photo_id, d.reason]),
  );

  /** What a step is actually doing, when the chip alone would not say. */
  const noteOf = (s: StripStep): string | undefined => {
    if (runsOnMac(placeKind, s)) {
      const m = macSteps[s as MacStep];
      const shown = macStepState(m, macRecord(s as MacStep));
      if (m && (shown.state === 'waiting' || shown.state === 'running')) {
        const age = formatAge(Date.now() - Date.parse(m.at));
        return shown.state === 'waiting'
          ? `waiting for the Mac… ${age}`
          : `running on the Mac… ${age}`;
      }
      // What the step did, off the run — whoever ran it, page or terminal.
      return (
        shown.message ??
        (placeKind === 'city' ? cityPartsNote(s, run?.step_results) : undefined) ??
        macStepNote(s as MacStep, run?.step_results[s === 'research' ? 'agent_research' : s])
      );
    }
    if (active?.step === s) {
      return activeStale
        ? `no response for ${formatAge(activeAgeMs ?? 0)} — re-run`
        : `running… ${formatAge(activeAgeMs ?? 0)}`;
    }
    if (s === 'ingest') {
      const r = run?.step_results.ingest as
        | {
            note?: string;
            pages_done?: number;
            pages_total?: number;
            pages_left?: number;
            added?: number;
          }
        | undefined;
      if (!r) return undefined;
      if (r.note) return r.note;
      const done = r.pages_done ?? 0;
      // The batch stopped on its clock. Saying which page it reached is the
      // difference between "click again" and "it did nothing".
      if ((r.pages_left ?? 0) > 0) {
        return `${done}/${r.pages_total ?? 0} pages · ${r.added ?? 0} photos — click again`;
      }
      return `${done} page${done === 1 ? '' : 's'} · ${r.added ?? 0} photos`;
    }
    if (s === 'tag') {
      const r = run?.step_results.tag as
        | {
            tagged?: number;
            total?: number;
            unreached?: number;
            failed?: number;
            rejected?: number;
            kept?: number;
          }
        | undefined;
      if (!r) return undefined;
      // Ran out of clock. Say how far it got — the difference between "click
      // again" and "it did nothing".
      if ((r.unreached ?? 0) > 0) {
        return `${r.tagged ?? 0}/${r.total ?? 0} tagged — click again`;
      }
      // Both halves, because both happened in the one step.
      const filterPart = `${r.rejected ?? 0} dropped · ${r.kept ?? 0} kept`;
      // Photos the tagger could not describe are not an error to hide: they
      // are sitting in Pending waiting for a person.
      return (r.failed ?? 0) > 0
        ? `${filterPart} · ${r.failed} undescribed`
        : `${r.tagged ?? 0} tagged · ${filterPart}`;
    }
    if (s === 'research' && researchPois.length > 0) return `${researchPois.length} places`;
    if (s === 'resolve' && resolveRaw) {
      return `${resolveRaw.resolved?.length ?? 0} on the map · ${resolveRaw.dropped?.length ?? 0} dropped`;
    }
    if (s === 'plan' && refusal?.error) {
      return refusal.error === 'no_community_footage'
        ? 'no photo of the community itself'
        : refusal.error.replaceAll('_', ' ');
    }
    if (s === 'generate' && plannedShots.length > 0 && shotsRendered < plannedShots.length) {
      return `rendering ${shotsRendered}/${plannedShots.length} clips`;
    }
    if (s === 'assemble' && latestAssembly) {
      if (latestAssembly.status === 'ready') {
        return latestAssembly.off_air ? 'ready — off air, review it' : 'film ready — on show';
      }
      if (latestAssembly.status === 'failed') return latestAssembly.error ?? 'failed';
      return `${latestAssembly.status}…`;
    }
    return undefined;
  };

  const [releasing, setReleasing] = useState(false);
  async function release(assemblyId: string) {
    setReleasing(true);
    setStepError(null);
    try {
      const res = await fetch(`${apiBase}/assemblies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ release: assemblyId }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
        setStepError(`put on show: ${body.message ?? body.error ?? `HTTP ${res.status}`}`);
      }
      await loadAssemblies();
    } finally {
      setReleasing(false);
    }
  }

  async function generateClip(
    photoId: string,
    engine?: string,
  ): Promise<{ ok: boolean; message?: string }> {
    // Reuse the latest run (or create one) and run the generate step for one
    // photo. The step route creates a photo_clips row (engine/duration from
    // the shot list); the seedance worker picks it up.
    const runsRes = await fetch(`${apiBase}/runs`);
    if (!runsRes.ok) return { ok: false, message: 'Could not load runs' };
    const runsBody = (await runsRes.json()) as {
      runs: Array<{ id: string; step_results: Record<string, unknown> }>;
    };
    let runId = runsBody.runs[0]?.id;
    if (!runId) {
      const createRes = await fetch(`${apiBase}/runs`, {
        method: 'POST',
      });
      if (!createRes.ok) return { ok: false, message: 'Could not create run' };
      const createBody = (await createRes.json()) as { run: { id: string } };
      runId = createBody.run.id;
    }
    const res = await fetch(`${apiBase}/runs/${runId}/step`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ step: 'generate', photoIds: [photoId], engine }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      return { ok: false, message: body.message ?? body.error ?? `HTTP ${res.status}` };
    }
    await loadClips();
    return { ok: true };
  }

  return (
    <div className="space-y-4">
      {/* 1 · Facts left, latest cut right. */}
      <TourHeader
        communityId={communityId}
        communityName={communityName}
        city={city}
        state={state}
        zip={zip}
        lat={lat}
        lng={lng}
        kind={kind}
        photoCount={photos.length}
        poiCount={poiCount}
        researchState={stateOf('research')}
        resolveState={stateOf('resolve')}
        researchSummary={researchPois.length > 0 ? `${researchPois.length} candidates` : null}
        resolveSummary={
          resolveRaw
            ? `${resolveRaw.resolved?.length ?? 0} resolved · ${resolveRaw.dropped?.length ?? 0} dropped`
            : null
        }
        researchPrompt={researchRaw?.prompt ?? null}
        researchPois={researchPois}
        resolvedPlaces={resolveRaw?.resolved ?? []}
        droppedPlaces={resolveRaw?.dropped ?? []}
        busy={!!running || (!!active?.step && !activeStale)}
        onRun={(s) => void runStep(s)}
        apiBase={apiBase}
      />

      {/* 2 · The whole pipeline as one row of chips. */}
      <TourStepStrip
        {...(placeKind === 'city'
          ? {
              automatedHint:
                'Runs the whole film on the Mac — research, profile, every fetch and tag, the pictures research asked for, script, plan, render — and cuts it off air for your review',
            }
          : {})}
        steps={steps}
        selected={chosenStep}
        onSelect={setChosenStep}
        // What the chosen step read and made, under the chips (phase880).
        detail={
          run ? (
            <StepDetail
              step={chosenStep}
              label={steps.find((x) => x.name === chosenStep)?.label ?? chosenStep}
              io={
                placeKind === 'city'
                  ? cityStepIO(chosenStep, run.step_results)
                  : communityStepIO(chosenStep, run.step_results, {
                      placeNames,
                      photos,
                      rejectedHere,
                    })
              }
            />
          ) : null
        }
        stateOf={stateOf}
        noteOf={noteOf}
        running={running}
        awaitingReview={awaitingReview}
        onRun={(s) => void runStep(s)}
        onRunAutomated={() => void runAutomated()}
        error={stepError}
      />

      {/* A cut made here is off air until it is reviewed (phase843). */}
      {latestAssembly?.status === 'ready' && latestAssembly.off_air ? (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-sm">
          <span>
            The newest cut is <strong>off air</strong>: the film on show has not changed. Watch it
            in the header, then put it on show.
          </span>
          <button
            type="button"
            disabled={releasing}
            onClick={() => void release(latestAssembly.id)}
            className="rounded-full bg-green px-4 py-1.5 font-medium text-white disabled:opacity-50"
          >
            {releasing ? 'Putting on show…' : 'Put on show'}
          </button>
        </div>
      ) : null}

      {/* A city's highlights against the photos each has (phase849): what the
           script may be written from, and what is still missing. */}
      {placeKind === 'city' ? <CityHighlightsPanel cityId={communityId} runId={run?.id} /> : null}

      {/* 3 · What the film will say. Written by plan, spoken at assembly —
           reviewable in between. Absent until plan has run. */}
      <NarrationPanel
        communityId={communityId}
        voice={narration?.voice}
        segments={narration?.segments ?? []}
        warnings={narration?.warnings ?? []}
        bgm={bgm}
        bgmUrl={bgmUrl}
        error={narration?.error}
        voiceEditable={placeKind === 'community'}
      />

      {/* 4 · The ingest step's input: which pages it may read. Sits directly
           above the table those photos land in. The list it shows is built by
           the step itself (`sourcesFromResearch` plus the community site's own
           subpages) — this surface no longer derives it from the run blob. */}
      {placeKind === 'community' ? (
        <PhotoSourcePanel communityId={communityId} onIngested={() => router.refresh()} />
      ) : null}

      {/* 5 · THE workspace. Open, full width — everything is managed here
           (owner 2026-08-19: "one big table to manage and display
           everything"). It used to be shut behind a <details>. */}
      <section className="rounded-2xl border border-line bg-surface p-4">
        {/* No heading here: PhotoTable owns the "All Photos" title. Two
            headings stacked on one table read as two tables (owner
            2026-08-19: "the format doesnt look right"). */}
        <PhotoTable
          table="poi_photos"
          storageBase={storageBase}
          bucket={bucket}
          photos={visible}
          onGenerateClip={generateClip}
          plan={planByPhoto}
          dropReasons={dropReasons}
          {...(placeKind === 'city' ? { cityId: communityId } : {})}
        />
      </section>
    </div>
  );
}

/**
 * How long a server-side claim may stand before it reads as a corpse.
 *
 * The step route is `maxDuration = 300` on Vercel; past that the function is
 * gone whether or not it finished, so 330s is the platform's own answer plus a
 * margin for the clock.
 */
const ACTIVE_STALE_MS = 330_000;

/**
 * One line of what a Mac step left on the run (phase849): how many photos a
 * fetch added, how many facts stood, how long the script runs.
 */
/**
 * A city's merged chip (phase886), both of its parts in one line: Google's
 * photos and Commons', the city's sites and the schools', tags and
 * fingerprints. Undefined for any other chip, or before the parts have run.
 */
function cityPartsNote(step: string, results: Record<string, unknown> | undefined) {
  const r = (key: string) => (results?.[key] ?? undefined) as Record<string, unknown> | undefined;
  const n = (v: unknown) => (typeof v === 'number' ? v : 0);
  if (step === 'photos' && r('photos')?.results) {
    const places = Object.keys(r('photos')?.results as object).length;
    return `${places} places · ${n(r('commons')?.added)} from Commons`;
  }
  if (step === 'ingest' && r('ingest')) {
    return `${n(r('ingest')?.added)} from sites · ${n(r('schools')?.added)} from schools`;
  }
  if (step === 'tag' && r('tag')) {
    const filter = r('filter');
    return `${n(r('tag')?.tagged)} tagged · ${n(filter?.rejected)} dropped · ${n(r('fingerprint')?.hashed)} fingerprinted`;
  }
  return undefined;
}

function macStepNote(step: MacStep, recorded: unknown): string | undefined {
  const r = recorded as Record<string, unknown> | undefined;
  if (!r || r.error) return undefined;
  const n = (v: unknown) => (typeof v === 'number' ? v : 0);
  switch (step) {
    case 'research': {
      const places = (
        r.agents as { gemini_a?: { parsed?: { highlights?: Array<{ kind?: string }> } | null } }
      )?.gemini_a?.parsed?.highlights;
      if (!places) return undefined;
      const homes = places.filter((h) => h.kind === 'homes').length;
      return `${places.length - homes} places · ${homes} neighbourhoods`;
    }
    case 'ingest':
      return r.pages_read === undefined
        ? undefined
        : `${n(r.added)} photos · ${n(r.pages_read)} pages`;
    case 'commons':
      return `${n(r.added)} photos`;
    case 'listings':
      return Array.isArray(r.neighbourhoods)
        ? `${n(r.added)} photos · ${r.neighbourhoods.length} neighbourhoods`
        : undefined;
    case 'schools':
      return `${n(r.added)} photos`;
    case 'profile': {
      const highlights = Array.isArray(r.highlights)
        ? (r.highlights as { verified?: boolean }[])
        : [];
      return highlights.length > 0
        ? `${highlights.filter((h) => h.verified).length} of ${highlights.length} facts stood`
        : undefined;
    }
    case 'page':
      return Array.isArray(r.parts) ? `${r.parts.length} parts written` : undefined;
    case 'shots':
      return Array.isArray(r.searches)
        ? `${r.searches.filter((x: { photos?: unknown }) => typeof x.photos === 'number').length} places · ${r.searches.length} pictures`
        : typeof r.skipped === 'string'
          ? 'no story'
          : undefined;
    case 'fingerprint':
      return `${n(r.hashed)} fingerprinted`;
    case 'story':
      return Array.isArray(r.beats)
        ? `${r.beats.length} beats · ${n(r.seconds)} s${Array.isArray(r.problems) && r.problems.length ? ` · ${r.problems.length} rule(s) open` : ''}`
        : undefined;
    case 'script':
      return r.lines === undefined
        ? undefined
        : `${n(r.lines)} lines · ${n(r.shots)} shots · ${n(r.seconds)} s`;
    default:
      return undefined;
  }
}

/** "42s" / "3m 05s" — long enough runs need the minutes. */
function formatAge(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  if (total < 60) return `${total}s`;
  return `${Math.floor(total / 60)}m ${String(total % 60).padStart(2, '0')}s`;
}
