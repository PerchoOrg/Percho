/**
 * Opens the iOS share sheet for a community or city (phase335). Kept apart
 * from `share-link.ts` so that file's tests never load react-native.
 */
import { Share } from "react-native";
import { useAgentStore } from "../../state/agent";
import { trackUsage } from "../usage/track";
import { type ShareTarget, shareContent } from "./share-link";

export function openShareSheet(
	target: ShareTarget,
	/** The buyer sent it somewhere — not called when they close the sheet. */
	onShared?: () => void,
): void {
	// A dismissed sheet resolves; a rejection here is the sheet failing to open,
	// which leaves nothing for the buyer to retry from a toast.
	// An agent's link carries who they are; the page shows their card (phase558).
	const agentSlug = useAgentStore.getState().agent?.slug;
	const shared = {
		kind: target.kind,
		target: target.kind === "home" ? target.id : target.slug,
	};
	trackUsage({ type: "share", ...shared });
	void Share.share(shareContent(target, agentSlug))
		.then((result) => {
			if (result.action !== Share.sharedAction) return;
			trackUsage({ type: "share_sent", ...shared });
			onShared?.();
		})
		.catch(() => {});
}
