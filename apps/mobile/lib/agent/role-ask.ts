/**
 * "Agent or buyer?" — asked once, right after sign-in (phase506).
 *
 * Owner 2026-12-01, after the first agent meet-up: 「这两天注册的人都是agents
 * 但是他们不知道还要点击这个button成为agent … 应该在注册的时候把这个确定下来
 * 然后拿到所有需要的信息」. The You tab's "I'm an agent" row was the only way
 * in, and nobody found it.
 *
 * The question is put to a signed-in account that has no agent card and has
 * not answered on this phone — a new account the moment it exists, and an
 * account from before this, once, the next time the app is open.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "percho-v3:role-asked:v1";

/** Screens the question never lands on top of: sign-in itself, and the agent's own. */
const BUSY = ["/auth", "/set-password", "/welcome", "/agent"];

export function shouldAskRole(s: {
	userId: string | null;
	/** Whose answer the agent store holds, and whether it has one. */
	agentFor: string | null;
	agentKnown: boolean;
	isAgent: boolean;
	/** Null until the phone's list has been read. */
	answered: readonly string[] | null;
	pathname: string;
}): boolean {
	if (!s.userId || s.answered === null) return false;
	if (s.agentFor !== s.userId || !s.agentKnown || s.isAgent) return false;
	if (s.answered.includes(s.userId)) return false;
	return !BUSY.some((p) => s.pathname === p || s.pathname.startsWith(`${p}/`));
}

export async function readAnswered(): Promise<string[]> {
	const raw = await AsyncStorage.getItem(KEY).catch(() => null);
	if (!raw) return [];
	try {
		const v: unknown = JSON.parse(raw);
		return Array.isArray(v)
			? v.filter((x): x is string => typeof x === "string")
			: [];
	} catch {
		return [];
	}
}

export async function markAnswered(userId: string): Promise<string[]> {
	const next = [...new Set([...(await readAnswered()), userId])];
	await AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
	return next;
}
