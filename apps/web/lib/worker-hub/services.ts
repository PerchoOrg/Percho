/**
 * What each service on the Mac mini is for, in words for whoever opens the
 * page (phase1268; owner 2026-12-25: 「简洁一点 我看不懂这么多哪些有用 给点注释」),
 * and what may be asked of it. PURE — the page and the Mac's reporter both
 * read it. A service not named here still shows, by its launchd name.
 */
import { agentFamily } from './host-parsers';

export const SERVICE_ACTIONS = ['restart', 'start', 'stop', 'drain'] as const;
export type ServiceAction = (typeof SERVICE_ACTIONS)[number];

export interface Service {
  /** What the page calls it, where its launchd name says something else. */
  name?: string;
  what: string;
  /** What stands still while it is off. */
  without: string;
  /**
   * It only keeps watch and does each job in a program of its own, so new code
   * reaches it without a restart: "running older code" would be no news.
   */
  fresh?: true;
}

const RENDER: Service = {
  what: 'Make the moving shots and cut the films.',
  without: 'No film is made.',
};

const SERVICES: Record<string, Service> = {
  'seedance-worker': {
    what: 'Sends photos to the paid video model and collects the clips. Idle most days.',
    without: 'No paid clip is made; films without one go on.',
  },
  'basic-pages': {
    what: 'Fills the page of every city and metro area that has no film, and notes what it found nothing for.',
    without: 'A new place opens on an empty page, and failed parts are not tried again.',
    fresh: true,
  },
  'board-loop': {
    what: 'Plans ten more communities an hour and puts their boards on Review.',
    without: 'No new boards arrive on Review.',
  },
  'codex-research': {
    what: 'Reads up on communities ahead of their boards, on the Codex plan.',
    without: 'Nothing new is researched; communities already researched still get boards.',
  },
  'community-facts': {
    // Not the Facts a community's page lists: those are researched once, for its film.
    name: 'Home prices and sizes',
    what: 'Counts each community’s home facts again from the sales feed, once a week, on Sunday.',
    without: 'Sizes, years and dues on community pages stop moving.',
  },
  'fmls-refresh': {
    what: 'Updates the homes for sale, four times a day.',
    without: 'Homes for sale in the app grow old.',
  },
  'fmls-stats': {
    what: 'Counts five years of sales once a day, and from them the list of what to film next.',
    without: 'The FMLS page and the film targets stop following what sells.',
  },
  'mac-report': {
    what: 'Sends this page its readings and runs what you ask for here.',
    without: 'This page goes blind and its buttons do nothing.',
    fresh: true,
  },
  'ota-status': {
    what: 'Compares the app on phones with the newest code, for the Dashboard.',
    without: '“Store app vs main” on the Dashboard stops moving.',
    fresh: true,
  },
  'picks-notify': {
    what: 'Tells agents and clients about Community Picks: new homes, a shortlist sent.',
    without: 'Those emails and pushes are not sent.',
    fresh: true,
  },
  'prune-films': {
    what: 'Clears films replaced a day ago from the video store, every night.',
    without: 'Every re-made film leaves its old copy, and the video store fills up.',
  },
  'prune-files': {
    what: 'Clears share videos of deleted films, and shots no film uses, from file storage, every night.',
    without: 'Every re-made film leaves its old files, and file storage grows.',
  },
  'request-notify': {
    what: 'Emails people when a community they asked for has its film.',
    without: 'They are not told.',
    fresh: true,
  },
  'share-cuts': {
    what: 'Makes the video file an agent sends a client.',
    without: '“Share video” in the app waits for ever.',
    fresh: true,
  },
  'site-coverage': {
    what: 'Counts what Percho covers and draws the map of it for the Agents page, every night.',
    without: 'The numbers and the map on percho.co stop growing.',
  },
  spotlights: {
    what: 'Cuts the Spotlights agents hand in.',
    without: 'A Spotlight handed in stays uncut.',
    fresh: true,
  },
};

export function serviceOf(id: string): Service | null {
  return agentFamily(id) === 'render' ? RENDER : (SERVICES[id] ?? null);
}

/** Whether the page may ask this of that service. */
export function mayAsk(id: string, action: ServiceAction): boolean {
  // Switched off, the reporter could not be told to switch itself on again.
  if (action === 'stop') return id !== 'mac-report';
  // Only the render workers know how to finish what is in their hands first.
  if (action === 'drain') return agentFamily(id) === 'render';
  return true;
}
