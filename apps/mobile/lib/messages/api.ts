/**
 * The buyer's messages with agents (phase1137) — `/api/mobile/messages*`. The
 * agent's side is among the agent's own calls (`lib/agent/api.ts`).
 */
import type {
	AgentToConnect,
	BuyerThread,
	BuyerThreadPage,
	FoundAgent,
	QuestionKey,
} from "@percho/shared/messages";
import { type Result, apiCall, problem } from "../agent/api";
import { apiBase } from "../api/base";
import { installId } from "../install-id";
import type { SentMedia } from "./media";

export type NewMessage = {
	/** Made on the phone: sent again after a lost answer, it is the same message. */
	id: string;
	agentId: string;
	body: string;
	question?: QuestionKey;
	communityId?: string;
	/** A home from Saved (phase1172); the words may then be none. */
	listingId?: string;
	/** Photos and videos, already put up (phase1174). */
	media?: SentMedia[];
};

/** What either side does to a conversation from the page of the other (phase1662). */
export type ThreadAction = "block" | "unblock" | "report";

export async function threadAct(action: ThreadAction) {
	return action === "report"
		? { action, installId: await installId() }
		: { action };
}

/** Where to put each photo or video of a message, by what it is (phase1174). */
export const prepareMedia = (mimes: readonly string[]) =>
	apiCall<{ uploads: { path: string; url: string }[] }>("/messages/media", {
		method: "POST",
		body: { items: mimes.map((mime) => ({ mime })) },
	});

export const listThreads = () =>
	apiCall<{ threads: BuyerThread[] }>("/messages");

/**
 * The agents a buyer can find and write to (phase1151). Open to anyone: a
 * buyer signs in at Send. Null when it could not be read.
 */
export async function listAgents(): Promise<FoundAgent[] | null> {
	try {
		const res = await fetch(`${apiBase()}/api/mobile/agents`);
		if (!res.ok) return null;
		const json = (await res.json()) as { agents?: FoundAgent[] };
		return Array.isArray(json.agents) ? json.agents : null;
	} catch {
		return null;
	}
}

/** Whose code or link it is (phase1636), for anyone: "none" when it is nobody's, "failed" when it could not be read. */
export async function agentToConnect(
	slug: string,
): Promise<AgentToConnect | "none" | "failed"> {
	try {
		const res = await fetch(
			`${apiBase()}/api/mobile/messages/with/${encodeURIComponent(slug)}`,
		);
		if (!res.ok) return res.status === 404 ? "none" : "failed";
		const json = (await res.json()) as { agent?: AgentToConnect };
		return json.agent ?? "none";
	} catch {
		return "failed";
	}
}

/** The conversation with the agent whose code or link was opened, begun if there was none. */
export const connectWith = (slug: string) =>
	apiCall<{ threadId: string }>(`/messages/with/${encodeURIComponent(slug)}`, {
		method: "POST",
		body: {},
	});

const opened = (
	r: Result<{ thread: BuyerThreadPage }>,
): Result<BuyerThreadPage> => (r.ok ? { ok: true, data: r.data.thread } : r);

/** Reading a conversation marks it read. */
export const getThread = async (id: string) =>
	opened(await apiCall(`/messages/${id}`));

export const sendMessage = async (message: NewMessage) =>
	opened(await apiCall("/messages", { method: "POST", body: message }));

export const actOnThread = async (id: string, action: ThreadAction) =>
	apiCall<{ ok: true }>(`/messages/${id}`, {
		method: "POST",
		body: await threadAct(action),
	});

/** What a message that did not go says to its sender. */
export function messageProblem(r: Extract<Result<never>, { ok: false }>) {
	if (r.error === "own") return "That is you. You can’t message yourself.";
	if (r.error === "blocked") return "Messages are off in this conversation.";
	if (r.status === 429) return "Too many messages. Try again in a minute.";
	return problem(r);
}
