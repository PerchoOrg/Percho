/**
 * Grouping the community film by CATEGORY, for the hero's jump strip.
 *
 * Owner, 2026-09-05: "dont say the poi name, just group them by tag or
 * category, it is too long to show all of them" — a tour visits 9–12 places
 * and a chip row of 12 proper nouns ("Forsyth County Public Library - Sharon
 * Forks Library") does not fit 390pt.
 *
 * This is the listing page's `lib/listing/rooms.ts` for a film instead of a
 * photo set: same shape (`groups` + `keyByIndex`), same rules — a chip jumps
 * to the group's FIRST member, the highlight follows whichever group the
 * current position belongs to, and the taxonomy is one that already exists in
 * the database rather than a second one invented here.
 *
 * That taxonomy is `community_pois.intent_bucket`, attached to each segment by
 * `apps/web/lib/feed/vertical-videos.ts`. Segments the join could not resolve
 * fall into `more`, which is also where the two buckets the page will not name
 * go — see `BUCKET_LABELS`.
 */
/** One place the tour's film visits — same rows as the card's dashed bar. */
export interface TourSegment {
  name: string;
  /** 0..1 — where in the film this place's clips END. */
  endFraction: number;
  /** `community_pois.intent_bucket`. Absent when the join could not resolve it. */
  bucket?: string;
  /** How far the place is from the community — "1.4 mi", "0 mi" for its own amenities. */
  distance?: string;
  /**
   * The chip's label, where the table below has none: a city film's
   * `signature` chapter is named per city ("Golf"). Wins over the table.
   */
  bucketLabel?: string;
}

/**
 * `intent_bucket` → chip label. Short: these sit over the film in a scrolling
 * row, and the listing's room chips ("Kitchen", "Baths") set the length.
 *
 * `other` and `asian_community` both resolve to `more` rather than to a label
 * of their own. `other` is the tagger's shrug and names nothing; the reasoning
 * for `asian_community` is in `apps/web/lib/communities/detail.ts`
 * (`NEARBY_BUCKET_DENYLIST`) — it is the same call, kept in both places so the
 * strip and the chart cannot disagree.
 */
const BUCKET_LABELS: Record<string, string> = {
  schools: 'Schools',
  dining: 'Food',
  shopping: 'Shopping',
  outdoor: 'Parks',
  waterfront: 'Water',
  fitness: 'Fitness',
  healthcare: 'Health',
  daily_errands: 'Errands',
  transit: 'Transit',
  nightlife: 'Nightlife',
  pets: 'Pets',
  kids: 'Kids',
  amenities: 'Amenities',
  civic: 'Civic',
  faith: 'Faith',
  work_hubs: 'Work',
  // A city film's chapters (phase331; the full list is phase345) — never a
  // community's intent bucket. `schools` and `outdoor` are shared with the
  // rows above; `signature` has no label here — the city names its own.
  overview: 'Overview',
  homes: 'Homes',
  commute: 'Commute',
  daily: 'Daily life',
  downtown: 'Downtown',
  events: 'Events',
  growth: 'Growth',
  history: 'History',
  future: "What's next",
};

/**
 * A community film's buckets in a handful of classes (phase575). A tour
 * visits ten or so kinds of place, most of them once, and a chip each —
 * "Water 1", "Errands 1", "Fitness 1" — was a row of crumbs (owner,
 * 2026-12-02: 「下面的标签太零散 做大类就好」). A bucket not listed here —
 * civic, healthcare, transit and the ones the page will not name — falls
 * into `more`.
 */
const BUCKET_CLASS: Record<string, { key: string; label: string }> = {
  amenities: { key: 'community', label: 'Community' },
  outdoor: { key: 'outdoors', label: 'Outdoors' },
  waterfront: { key: 'outdoors', label: 'Outdoors' },
  pets: { key: 'outdoors', label: 'Outdoors' },
  schools: { key: 'schools', label: 'Schools' },
  dining: { key: 'food_shops', label: 'Food & shops' },
  shopping: { key: 'food_shops', label: 'Food & shops' },
  daily_errands: { key: 'food_shops', label: 'Food & shops' },
  nightlife: { key: 'food_shops', label: 'Food & shops' },
  kids: { key: 'activities', label: 'Activities' },
  fitness: { key: 'activities', label: 'Activities' },
};

/** The label a bucket prints, or `null` when the page will not name it. */
export function bucketLabel(bucket: string): string | null {
  return BUCKET_LABELS[bucket] ?? null;
}

export interface TourGroup {
  /** `intent_bucket`, or `more` for the unnamed remainder. */
  key: string;
  label: string;
  /** Places in this group. */
  count: number;
  /** Segment index of the group's first place, 0-based. */
  firstSegmentIndex: number;
}

export interface TourGroups {
  groups: TourGroup[];
  /** Segment index → group key, for the highlight. */
  keyByIndex: string[];
}

const EMPTY: TourGroups = { groups: [], keyByIndex: [] };

/**
 * One group per category, in the order the film first reaches each.
 *
 * Returns nothing when NO segment carries a bucket: every chip would read
 * "More", which is chrome that tells the buyer nothing. A film whose places
 * cannot be categorised gets no strip, the same way the listing hero hides its
 * strip when no photo carries a room.
 *
 * `classes`: a community film's chips, one per class of place rather than one
 * per bucket (`BUCKET_CLASS`). A city film's chapters are already that broad
 * and are left as they are.
 */
export function buildTourGroups(
  segments: readonly TourSegment[],
  opts: { classes?: boolean } = {},
): TourGroups {
  if (segments.length === 0) return EMPTY;
  if (!segments.some((s) => s.bucket && (s.bucketLabel ?? bucketLabel(s.bucket)))) return EMPTY;

  const keyByIndex: string[] = [];
  const groups: TourGroup[] = [];
  const byKey = new Map<string, TourGroup>();

  for (let i = 0; i < segments.length; i++) {
    const bucket = segments[i]?.bucket ?? '';
    const cls = opts.classes ? BUCKET_CLASS[bucket] : undefined;
    const label =
      cls?.label ??
      (bucket && !opts.classes ? (segments[i]?.bucketLabel ?? bucketLabel(bucket)) : null);
    const key = cls?.key ?? (label ? bucket : 'more');
    keyByIndex.push(key);

    const existing = byKey.get(key);
    if (existing) {
      existing.count += 1;
      continue;
    }
    const group: TourGroup = {
      key,
      label: label ?? 'More',
      count: 1,
      firstSegmentIndex: i,
    };
    byKey.set(key, group);
    groups.push(group);
  }

  return { groups, keyByIndex };
}

/**
 * How much of each group has played at `ratio` (0..1 of the film), by group
 * key — the fill of the hero's segmented bar (phase578). By time, not by
 * order: a class the film returns to later is part played until it has.
 */
export function tourGroupProgress(
  segments: readonly TourSegment[],
  keyByIndex: readonly string[],
  ratio: number,
): Record<string, number> {
  const total: Record<string, number> = {};
  const played: Record<string, number> = {};
  let start = 0;
  segments.forEach((seg, i) => {
    const key = keyByIndex[i] ?? 'more';
    const span = Math.max(0, seg.endFraction - start);
    total[key] = (total[key] ?? 0) + span;
    played[key] = (played[key] ?? 0) + Math.min(span, Math.max(0, ratio - start));
    start = seg.endFraction;
  });
  const out: Record<string, number> = {};
  for (const key of Object.keys(total)) {
    const t = total[key] ?? 0;
    out[key] = t > 0 ? (played[key] ?? 0) / t : 0;
  }
  return out;
}

/** One chapter of a city film on the card's progress bar. */
export interface TourChapter {
  key: string;
  label: string;
  /** 0..1 — where the chapter ENDS. */
  endFraction: number;
}

/**
 * A city film's chapters, in film order: consecutive segments of one chapter
 * become one stretch of the bar (owner 2026-11-16: "可视化视频进度 模块化内容
 * 可以让人自主选择"). A chapter the film returns to later is a second stretch —
 * the bar is a timeline, so it never reorders.
 *
 * Empty unless EVERY segment belongs to a named chapter: a bar that is part
 * chapters and part unnamed gaps would promise a jump it cannot label.
 */
export function buildTourChapters(segments: readonly TourSegment[]): TourChapter[] {
  const out: TourChapter[] = [];
  for (const seg of segments) {
    const label = seg.bucket ? (seg.bucketLabel ?? bucketLabel(seg.bucket)) : null;
    if (!seg.bucket || !label) return [];
    const last = out[out.length - 1];
    if (last && last.key === seg.bucket) last.endFraction = seg.endFraction;
    else out.push({ key: seg.bucket, label, endFraction: seg.endFraction });
  }
  return out;
}
