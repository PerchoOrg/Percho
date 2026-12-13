/**
 * The Dashboard's newer readings of `mobile_events` (phase1038 — owner
 * 2026-12-13, 「全做」 on the review of what the Dashboard should add): what
 * people answered on the question cards and on the first open, which app
 * build they run, and the taps already recorded but never shown. Pure, like
 * `summary.ts`: rows in, tables out.
 */
import type { UsageRow } from './summary';

function field(payload: UsageRow['payload'], key: string): unknown {
  return payload && typeof payload === 'object' && !Array.isArray(payload)
    ? payload[key]
    : undefined;
}
const str = (p: UsageRow['payload'], key: string) => {
  const v = field(p, key);
  return typeof v === 'string' ? v : '';
};

export interface QuestionRow {
  /** The question card's id, `to-drive`. */
  id: string;
  /** Installs that answered it. */
  installs: number;
  /** Each answer and how many installs gave it, most first. */
  answers: { answer: string; installs: number }[];
}

/**
 * Question cards answered, by question. An answer is the swipe on a
 * `tradeoff` card; since phase1038 it carries its words, before that only
 * the door ("left" / "right"), which is all an older build can say. An
 * install that answered twice (after "Reset preferences") counts its last.
 */
export function questionRows(rows: readonly UsageRow[]): QuestionRow[] {
  const last = new Map<string, Map<string, string>>();
  for (const r of rows) {
    if (r.type !== 'swipe' || str(r.payload, 'cardType') !== 'tradeoff') continue;
    const id = str(r.payload, 'cardId');
    if (!id) continue;
    const words =
      str(r.payload, 'answer') ||
      (str(r.payload, 'verdict') === 'R' ? 'right door (older build)' : 'left door (older build)');
    const byInstall = last.get(id) ?? new Map<string, string>();
    byInstall.set(r.install_id, words);
    last.set(id, byInstall);
  }
  return [...last.entries()]
    .map(([id, byInstall]) => {
      const counts = new Map<string, number>();
      for (const a of byInstall.values()) counts.set(a, (counts.get(a) ?? 0) + 1);
      return {
        id,
        installs: byInstall.size,
        answers: [...counts.entries()]
          .map(([answer, installs]) => ({ answer, installs }))
          .sort((a, b) => b.installs - a.installs || a.answer.localeCompare(b.answer)),
      };
    })
    .sort((a, b) => b.installs - a.installs || a.id.localeCompare(b.id));
}

/**
 * Installs by the app they ran last: its version, and whether it was on an
 * update (OTA) or the build's own bundle. Read from each install's newest
 * `app_open`.
 */
export function versionRows(rows: readonly UsageRow[]): { version: string; installs: number }[] {
  const latest = new Map<string, UsageRow>();
  for (const r of rows) {
    if (r.type !== 'app_open') continue;
    const was = latest.get(r.install_id);
    if (!was || r.at >= was.at) latest.set(r.install_id, r);
  }
  const counts = new Map<string, number>();
  for (const r of latest.values()) {
    const v = `${str(r.payload, 'version') || '?'}${str(r.payload, 'updateId') ? '' : ' · store bundle'}`;
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([version, installs]) => ({ version, installs }))
    .sort((a, b) => b.installs - a.installs || b.version.localeCompare(a.version));
}

export interface Taps {
  shareOpened: number;
  shareSent: number;
  signInTries: number;
  signInFailed: number;
  exploreTaps: number;
  finderOpens: number;
  tutorialsDone: number;
  tutorialsSkipped: number;
  /** First-open answers (phase1038); older builds send none. */
  buyers: number;
  agents: number;
}

/** Counts of the taps the app records that the rest of the page does not show. */
export function taps(rows: readonly UsageRow[]): Taps {
  const t: Taps = {
    shareOpened: 0,
    shareSent: 0,
    signInTries: 0,
    signInFailed: 0,
    exploreTaps: 0,
    finderOpens: 0,
    tutorialsDone: 0,
    tutorialsSkipped: 0,
    buyers: 0,
    agents: 0,
  };
  for (const r of rows) {
    switch (r.type) {
      case 'share':
        t.shareOpened += 1;
        break;
      case 'share_sent':
        t.shareSent += 1;
        break;
      case 'auth':
        t.signInTries += 1;
        if (field(r.payload, 'ok') !== true) t.signInFailed += 1;
        break;
      case 'explore_tap':
        t.exploreTaps += 1;
        break;
      case 'finder_open':
        t.finderOpens += 1;
        break;
      case 'tutorial_end':
        if (field(r.payload, 'skipped') === true) t.tutorialsSkipped += 1;
        else t.tutorialsDone += 1;
        break;
      case 'role_pick':
        if (str(r.payload, 'role') === 'agent') t.agents += 1;
        else t.buyers += 1;
        break;
    }
  }
  return t;
}

/**
 * Where a `percho.co/app` tap came from, by the name on the link: the site's
 * own buttons (`landing-*`, `page-*`) apart from links handed out.
 */
export function isSiteButton(source: string | null): boolean {
  return !!source && /^(landing|page)-/.test(source);
}

export interface SiteRow {
  at: string;
  path: string;
  visit: string | null;
  referrer: string | null;
  source: string | null;
  phone: boolean;
}

export interface SiteSummary {
  views: number;
  /** Distinct tab sessions; views sent without one count one each. */
  visits: number;
  phoneShare: number | null;
  pages: [string, number][];
  from: [string, number][];
}

/** "/c/vickery" → "/c/…": a kind of page, for the top-pages table. */
export function pageKind(path: string): string {
  const m = path.match(/^\/(c|city|v|p|watch|go)\/.+/);
  return m ? `/${m[1]}/…` : path;
}

export function siteSummary(rows: readonly SiteRow[]): SiteSummary {
  const visits = new Set<string>();
  let anonymous = 0;
  let phones = 0;
  const pages = new Map<string, number>();
  const from = new Map<string, number>();
  const firstOfVisit = new Set<string>();
  for (const r of rows) {
    if (r.visit) visits.add(r.visit);
    else anonymous += 1;
    if (r.phone) phones += 1;
    const kind = pageKind(r.path);
    pages.set(kind, (pages.get(kind) ?? 0) + 1);
    // A visit's way in is its first view's referrer or source.
    const key = r.visit ?? `#${anonymous}`;
    if (firstOfVisit.has(key)) continue;
    firstOfVisit.add(key);
    const way = r.source ? `?s=${r.source}` : (r.referrer ?? 'typed or bookmarked');
    from.set(way, (from.get(way) ?? 0) + 1);
  }
  const top = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  return {
    views: rows.length,
    visits: visits.size + anonymous,
    phoneShare: rows.length ? phones / rows.length : null,
    pages: top(pages),
    from: top(from),
  };
}
