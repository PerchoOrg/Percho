/**
 * An agent's way in, and where a phone is in it.
 *
 * Nobody is asked "agent or buyer?" any more (phase1514; owner 2026-12-29,
 * 「按照你说的做」 on `/demos/content-first-v1`, told that it takes back his
 * 「第一次下载的user 必须选择agent或者buyer 不能skip」 of 2026-12-10): a new
 * phone opens on its first film. From phase876 the question was the first
 * screen (`/welcome`), and from phase506 it came after sign-in. Of 17 new
 * phones that answered "buyer" in the question's last nine days, 6 never
 * watched a film.
 *
 * What stands of 2026-12-10 is the agent's half, 「如果是agent 必须要注册 不能
 * skip」 (`/demos/role-choice-v2`, 「可以」): whoever taps "I'm a real estate
 * agent" — a row on the first question card, on the You tab signed out and at
 * the foot of sign-in (`state/role-ask.ts`, `startAgent`) — is owed an
 * account, then the card, and has no way into the app until both are done; a
 * kill half-way opens on the unfinished step. Back on the account's page and
 * the × on the card's (phase1614) take the tap back.
 *
 * A buyer is owed nothing: no sign-up page since phase1083 (owner
 * 2026-12-20, 「全部按照推荐的做」 on `/demos/app-subtraction-v1`), and they
 * are asked to sign in the first time they tap a heart (`state/saved.ts`).
 *
 * Where the phone is in that is one value kept on the phone (`RoleStage`).
 * `roleRoute` turns it, with who is signed in, into the screen owed next.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "percho-v3:role:v2";

/**
 * Nothing said, an agent part-way through, or finished. `"buyer"` is only
 * ever read: a build before phase1083 kept it while the buyer's sign-up page
 * was up, and it counts as finished. `"done"` is an agent whose card exists,
 * or a phone that answered "buyer" while the question was asked.
 */
export type RoleStage = "none" | "agent" | "buyer" | "done";

/** Screens an agent's step never lands on top of: sign-in itself, and the agent's own. */
const BUSY = ["/auth", "/set-password", "/agent"];

export interface RoleState {
	/** Null until the phone's answer has been read. */
	stage: RoleStage | null;
	userId: string | null;
	/** Whose answer the agent store holds, and whether it has one. */
	agentFor: string | null;
	agentKnown: boolean;
	isAgent: boolean;
}

/**
 * What is owed next: a screen to show, `"done"` when the phone has finished
 * (an agent's card exists), or null for nothing — a phone that said nothing
 * is a buyer's, and the rest are still reading or waiting on the server.
 */
export function roleRoute(s: RoleState): string | "done" | null {
	if (s.stage === null || s.stage === "done") return null;
	const known = s.userId !== null && s.agentFor === s.userId && s.agentKnown;
	if (known && s.isAgent) return "done";
	if (s.stage === "none") return null;
	if (s.stage === "buyer") return "done";
	if (s.userId === null) return "/auth?role=agent";
	return known ? "/agent/join?first=1" : null;
}

/** True on the screens an agent's steps never cover. */
export function isRoleBusy(pathname: string): boolean {
	return BUSY.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function isStage(v: unknown): v is RoleStage {
	return v === "none" || v === "agent" || v === "buyer" || v === "done";
}

export async function readRole(): Promise<RoleStage> {
	const raw = await AsyncStorage.getItem(KEY).catch(() => null);
	return isStage(raw) ? raw : "none";
}

export async function writeRole(stage: RoleStage): Promise<void> {
	await AsyncStorage.setItem(KEY, stage).catch(() => {});
}
