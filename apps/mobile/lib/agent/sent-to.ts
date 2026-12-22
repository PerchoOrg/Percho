/**
 * One client of Send picks has been sent their link — from the flow's last
 * step, or from the preview's Share link (phase1122). After the last of them
 * the flow is over: the draft is cleared and the Agent tab shows (phase914).
 * True when it was the last; else the flow moves on to the next client.
 */
import { router } from "expo-router";
import { usePicksDraft } from "../../state/picks-draft";
import { askForPush } from "../push/device";

export function sentTo(userId: string | null, client: string): boolean {
	const { draft, patch, reset } = usePicksDraft.getState();
	const sent = [...new Set([...draft.sent, client])];
	patch(userId, { sent });
	if (draft.clients.some((c) => !sent.includes(c))) return false;
	// New homes come by push when they follow the list (phase945): asked
	// here, when there is something to be told about.
	if (draft.watchNew) void askForPush();
	reset(userId);
	if (router.canDismiss()) router.dismissAll();
	router.navigate("/(tabs)/agent");
	return true;
}
