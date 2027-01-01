/**
 * One client of Send picks has been sent their link — from the flow's last
 * step, or from the preview's Share link (phase1122). After the last of them
 * the flow is over: the draft is cleared and the Agent tab shows (phase914).
 * True when it was the last; else the flow moves on to the next client.
 *
 * Picks for several people, or for anyone with the link, end on the page that
 * shows who picked what (phase1636): there is no one client to go back to. The
 * link is said to be out before that page is read (phase1646): it read "Draft ·
 * not sent yet" to an agent who had sent it to everybody.
 */
import { router } from "expo-router";
import { useAgentStore } from "../../state/agent";
import { usePicksDraft } from "../../state/picks-draft";
import { askForPush } from "../push/device";
import { updatePick } from "./api";
import { LINK } from "./several";

export async function sentTo(
	userId: string | null,
	...clients: readonly string[]
): Promise<boolean> {
	const { draft, patch, reset } = usePicksDraft.getState();
	const sent = [...new Set([...draft.sent, ...clients])];
	patch(userId, { sent });
	if (draft.clients.some((c) => !sent.includes(c))) return false;
	// New homes come by push when they follow the list (phase945): asked
	// here, when there is something to be told about.
	if (draft.watchNew) void askForPush();
	const link = draft.lists[LINK];
	if (link && !clients.includes(LINK)) {
		// Everybody on it has theirs in the app: it is a draft no more. One that
		// went out itself has been said to (`updatePick`, where it was shared).
		await updatePick(link, { shared: true });
		void useAgentStore.getState().loadPicks();
	}
	reset(userId);
	if (router.canDismiss()) router.dismissAll();
	router.navigate("/(tabs)/agent");
	if (link)
		router.push({ pathname: "/agent/picks/[id]", params: { id: link } });
	return true;
}
