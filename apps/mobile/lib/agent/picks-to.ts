/**
 * Community Picks for whoever a conversation is with, from its ＋: Send picks
 * on its second step, which ends back there. Nothing is asked (phase1172):
 * picks in hand for somebody else are kept, this one's own unfinished ones go
 * on.
 *
 * The same from an agent's conversation with another agent (phase1669; owner,
 * 2027-01-01: 「message里选择communities应默认走community picks的流程」). It sent
 * each community there as a card of its own since phase1179.
 */
import { router } from "expo-router";
import { usePicksDraft } from "../../state/picks-draft";

export function sendPicksTo(
	userId: string,
	to: {
		name: string;
		/** Their conversation; null while they have no account. */
		threadId: string | null;
		/** The client's page it is opened from, by its key. */
		chat?: string;
	},
): void {
	usePicksDraft.getState().begin(userId, {
		clients: [to.name],
		...(to.threadId ? { threads: { [to.name]: to.threadId } } : {}),
		chat: to.chat ?? null,
		step: 2,
		reached: 2,
	});
	router.push("/agent/picks/new");
}
