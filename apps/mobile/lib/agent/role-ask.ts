/**
 * "Agent or buyer?" — asked on the first open of the app (phase876; it was
 * asked only after sign-in from phase506, so a phone that never signed in
 * never saw it).
 *
 * Owner 2026-12-10: 「第一次下载的user 必须选择agent或者buyer 不能skip 如果是
 * agent 必须要注册 不能skip」, and on `/demos/role-choice-v1`: buyers are still
 * led to sign up — 「the current design makes them skip the login.. thats
 * wrong」. He said 「可以」 to `/demos/role-choice-v2`:
 *   - agent: account, then the card, and no way into the app until both are
 *     done — a kill half-way opens on the unfinished step;
 *   - buyer: the sign-up page, with a quiet "Not now" (App Review 5.1.1(v)
 *     rejects a forced sign-in for what needs no account).
 *
 * phase1083 takes the buyer's half of that back (owner 2026-12-20, 「全部按照
 * 推荐的做」 on `/demos/app-subtraction-v1`, told that it reverses his word of
 * 2026-12-10): a buyer who answers goes straight to the feed with no sign-up
 * page, and is asked to sign in the first time they tap a heart
 * (`state/saved.ts`). The agent's half stands.
 *
 * Where the phone is in that is one value kept on the phone (`RoleStage`).
 * `roleRoute` turns it, with who is signed in, into the screen owed next.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "percho-v3:role:v2";
/** phase506's list of accounts that answered after sign-in. Read, never written. */
const LEGACY_KEY = "percho-v3:role-asked:v1";

/**
 * Never answered, an agent part-way through, or finished. `"buyer"` is only
 * ever read: a build before phase1083 kept it while the buyer's sign-up page
 * was up, and it counts as finished.
 */
export type RoleStage = "none" | "agent" | "buyer" | "done";

/** Screens the question never lands on top of: sign-in itself, and the agent's own. */
const BUSY = ["/auth", "/set-password", "/welcome", "/agent"];

export interface RoleState {
	/** Null until the phone's answer has been read. */
	stage: RoleStage | null;
	/** Accounts that answered phase506's question on this phone. */
	legacy: readonly string[];
	userId: string | null;
	/** Whose answer the agent store holds, and whether it has one. */
	agentFor: string | null;
	agentKnown: boolean;
	isAgent: boolean;
}

/**
 * What is owed next: a screen to show, `"done"` when the phone has finished
 * (an agent's card exists, a buyer answered, an account answered before),
 * or null for nothing yet — still reading, or waiting on the server.
 */
export function roleRoute(s: RoleState): string | "done" | null {
	if (s.stage === null || s.stage === "done") return null;
	const known = s.userId !== null && s.agentFor === s.userId && s.agentKnown;
	if (known && s.isAgent) return "done";
	if (s.stage === "none") {
		if (s.userId === null) return "/welcome";
		if (!known) return null;
		return s.legacy.includes(s.userId) ? "done" : "/welcome";
	}
	if (s.stage === "buyer") return "done";
	if (s.userId === null) return "/auth?role=agent";
	return known ? "/agent/join?first=1" : null;
}

/** True on the screens the question and its steps never cover. */
export function isRoleBusy(pathname: string): boolean {
	return BUSY.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function isStage(v: unknown): v is RoleStage {
	return v === "none" || v === "agent" || v === "buyer" || v === "done";
}

export async function readRole(): Promise<{
	stage: RoleStage;
	legacy: string[];
}> {
	const [raw, legacyRaw] = await Promise.all([
		AsyncStorage.getItem(KEY).catch(() => null),
		AsyncStorage.getItem(LEGACY_KEY).catch(() => null),
	]);
	let legacy: string[] = [];
	try {
		const v: unknown = legacyRaw ? JSON.parse(legacyRaw) : [];
		if (Array.isArray(v)) {
			legacy = v.filter((x): x is string => typeof x === "string");
		}
	} catch {
		legacy = [];
	}
	return { stage: isStage(raw) ? raw : "none", legacy };
}

export async function writeRole(stage: RoleStage): Promise<void> {
	await AsyncStorage.setItem(KEY, stage).catch(() => {});
}
