/**
 * When a phone may change to a new version by itself (phase1654). Owner,
 * 2027-01-01: 「这个 OTA 感觉你很难让用户去退出两次」, then 「一定要做，现在就做」
 * and 「无缝的升级，不用用户去干预」.
 *
 * expo-updates looks for an update only when the app is started, and runs it at
 * the start after that: closed twice, or never. Now the app changes over at the
 * two moments it is least felt:
 *   · as it starts, behind the launch drawing, when the update is on the phone
 *     by the time the mark is drawn (phase1655). The download is 2.5 MB, 0.4 s
 *     on a good network, and the drawing takes 2.6;
 *   · as it is come back to after a while away (iOS does the same to an app it
 *     has closed for memory). It looks for the next one each time it is.
 * Not while something is being done: see `mayTake`.
 *
 * Pure: no clock, no device. The device's half is `seamless.ts`.
 */

/**
 * Away this long, a person is no longer in the middle of something. Of 620
 * returns in the two weeks before, more than half were within a minute (a text
 * answered, a call), and 220 after two. Ten until phase1655; owner, 2027-01-01:
 * 「为啥要等10分钟 能不能再快点」.
 */
export const AWAY_MS = 2 * 60_000;

/** As short as `AWAY_MS`, so that every return long enough to take one looks. */
export const LOOK_EVERY_MS = AWAY_MS;

/** The tabs, as paths: the screens the app can be put back on as they were. */
export const TAB_PATHS = [
	"/feed",
	"/search",
	"/saved",
	"/messages",
	"/agent",
	"/you",
] as const;
export type TabPath = (typeof TAB_PATHS)[number];

export const tabPath = (path: unknown): TabPath | null =>
	TAB_PATHS.find((t) => t === path) ?? null;

export interface Moment {
	/** The update on the phone and not running: its id. Null when there is none. */
	ready: string | null;
	/** The update the app last started over for. */
	taken: string | null;
	/** How long the app was away. `Infinity` as it starts: nothing is in hand. */
	awayMs: number;
	path: string;
	/** Files going up, or a video being fetched to share. */
	busy: boolean;
}

/**
 * Only from a tab: a page over the tabs is something being read or written (a
 * message, a list of picks, a sign-in), and a link or a notification that
 * brought the person back has put its own page there. Never twice for one
 * update: one that does not start is rolled back by expo-updates, and would
 * otherwise start the app over at every return.
 */
export function mayTake(m: Moment): boolean {
	return (
		m.ready !== null &&
		m.ready !== m.taken &&
		m.awayMs >= AWAY_MS &&
		tabPath(m.path) !== null &&
		!m.busy
	);
}

/** What is kept over the restart: which update, and the tab to come back on. */
export interface Taken {
	id: string;
	tab: TabPath;
}

export function readTaken(raw: string | null): Taken | null {
	if (!raw) return null;
	try {
		const v: unknown = JSON.parse(raw);
		if (typeof v !== "object" || v === null) return null;
		const { id, tab } = v as { id?: unknown; tab?: unknown };
		const path = tabPath(tab);
		return typeof id === "string" && path ? { id, tab: path } : null;
	} catch {
		return null;
	}
}
