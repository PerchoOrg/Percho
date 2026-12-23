/**
 * How far each agent has gone, from signing up to a client reaching the App
 * Store (phase1155) — the Dashboard's "Agents, one by one".
 *
 * Owner 2026-12-22, getting ready to market through agents: the Dashboard
 * counted agents, lists and shares as totals and could not say which agent
 * had done what. Pure, like `summary.ts`: rows in, rows out.
 *
 * A client is tied to an agent by the name on the link, never by who the
 * client is: a shared film's page is counted as `share-<slug>`
 * (`PageViewBeacon`), its button the same (`watchCta`), a shared video's QR
 * code as `video-<slug>` (`share-cut.ts`) — each cut to the 40 characters a
 * source may have.
 */

export interface AgentRow {
  id: string;
  user_id: string;
  slug: string;
  name: string;
  brokerage: string | null;
  created_at: string;
}

export interface AgentActivity {
  /** `share_sent` events: one per film sent from the app while signed in. */
  shares: readonly { user_id: string | null }[];
  picks: readonly {
    agent_id: string;
    draft: boolean;
    sent_at: string | null;
    opened_at: string | null;
  }[];
  spotlights: readonly { agent_id: string; status: string }[];
  /** `site_views.source` of each page shown. */
  views: readonly { source: string | null }[];
  /** `link_clicks.source` of each tap on a link to the App Store. */
  taps: readonly { source: string | null }[];
}

export interface AgentSteps {
  slug: string;
  name: string;
  brokerage: string | null;
  signedUp: string;
  /** Films sent from the app's share button. */
  shares: number;
  picksSent: number;
  /** Lists somebody opened — the agent's own tap on the link counts too. */
  picksOpened: number;
  spotlightsLive: number;
  /** Times a film this agent shared was shown on the web. */
  linkViews: number;
  /** Taps from this agent's shared films and videos on to the App Store. */
  storeTaps: number;
}

/** The names an agent's links are counted under. */
export function agentSources(slug: string): string[] {
  return [`share-${slug}`.slice(0, 40), `video-${slug}`.slice(0, 40)];
}

function tally<T>(rows: readonly T[], key: (row: T) => string | null): Map<string, number> {
  const out = new Map<string, number>();
  for (const row of rows) {
    const k = key(row);
    if (k !== null) out.set(k, (out.get(k) ?? 0) + 1);
  }
  return out;
}

/** One row per agent, the newest sign-up first. */
export function agentSteps(agents: readonly AgentRow[], did: AgentActivity): AgentSteps[] {
  const shares = tally(did.shares, (s) => s.user_id);
  const sent = did.picks.filter((p) => p.sent_at && !p.draft);
  const picksSent = tally(sent, (p) => p.agent_id);
  const picksOpened = tally(
    sent.filter((p) => p.opened_at),
    (p) => p.agent_id,
  );
  const live = tally(
    did.spotlights.filter((f) => f.status === 'live'),
    (f) => f.agent_id,
  );
  const views = tally(did.views, (v) => v.source);
  const taps = tally(did.taps, (t) => t.source);
  return [...agents]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((a) => {
      const [share = '', video = ''] = agentSources(a.slug);
      return {
        slug: a.slug,
        name: a.name,
        brokerage: a.brokerage,
        signedUp: a.created_at,
        shares: shares.get(a.user_id) ?? 0,
        picksSent: picksSent.get(a.id) ?? 0,
        picksOpened: picksOpened.get(a.id) ?? 0,
        spotlightsLive: live.get(a.id) ?? 0,
        linkViews: views.get(share) ?? 0,
        storeTaps: (taps.get(share) ?? 0) + (taps.get(video) ?? 0),
      };
    });
}

export interface AgentFunnel {
  signedUp: number;
  /** Sent a film, sent a list or put a Spotlight on show. */
  sent: number;
  /** Something they sent was opened. */
  opened: number;
  /** Somebody went on from it to the App Store. */
  tapped: number;
}

/**
 * How many agents reached each step. A later step counts for the ones before
 * it: a film shared before the agent signed in leaves no share event, and its
 * views still say it was sent.
 */
export function agentFunnel(rows: readonly AgentSteps[]): AgentFunnel {
  const tapped = rows.filter((r) => r.storeTaps > 0);
  const opened = rows.filter((r) => r.storeTaps > 0 || r.picksOpened + r.linkViews > 0);
  const sent = rows.filter(
    (r) =>
      r.storeTaps > 0 ||
      r.picksOpened + r.linkViews > 0 ||
      r.shares + r.picksSent + r.spotlightsLive > 0,
  );
  return {
    signedUp: rows.length,
    sent: sent.length,
    opened: opened.length,
    tapped: tapped.length,
  };
}
