/**
 * The buyer's messages with agents (phase1135) — `/api/mobile/messages*`. The
 * agent's side is among the agent's own calls (`lib/agent/api.ts`).
 */
import type {
	BuyerThread,
	BuyerThreadPage,
	QuestionKey,
} from "@percho/shared/messages";
import { type Result, apiCall, problem } from "../agent/api";
import { installId } from "../install-id";

export type NewMessage = {
	/** Made on the phone: sent again after a lost answer, it is the same message. */
	id: string;
	agentId: string;
	body: string;
	question?: QuestionKey;
	communityId?: string;
};

/** What either side does to a conversation from its "…" menu. */
export type ThreadAction = "block" | "unblock" | "report";

export async function threadAct(action: ThreadAction) {
	return action === "report"
		? { action, installId: await installId() }
		: { action };
}

export const listThreads = () =>
	apiCall<{ threads: BuyerThread[] }>("/messages");

/** Reading a conversation marks it read. */
export const getThread = (id: string) =>
	apiCall<{ thread: BuyerThreadPage }>(`/messages/${id}`);

export const sendMessage = (message: NewMessage) =>
	apiCall<{ thread: BuyerThreadPage }>("/messages", {
		method: "POST",
		body: message,
	});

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
