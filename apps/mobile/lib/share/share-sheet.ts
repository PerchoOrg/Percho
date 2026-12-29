/**
 * What the share button does for a community, a city, a metro area or a home
 * (phase335).
 * Kept apart from `share-link.ts` so that file's tests never load
 * react-native.
 *
 * A buyer gets iOS's share sheet with the link, at once. A signed-in agent
 * gets Percho's own panel first (phase637, `AgentSharePanel`): the link, or
 * the film as a file for the apps that take no link. Never a home's film, and
 * not a metro area's: the server makes a file of a community's or a city's
 * film only (`ShareVideo`), so an area goes out as its link, the agent's name
 * on it.
 */
import { Platform, Share } from "react-native";
import { useAgentStore } from "../../state/agent";
import { useSharePanel } from "../../state/share-panel";
import { trackUsage } from "../usage/track";
import { type ShareTarget, shareContent } from "./share-link";

const usageTarget = (target: ShareTarget) => ({
	kind: target.kind,
	target: target.kind === "home" ? target.id : target.slug,
});

/**
 * iOS's share sheet with the link. An agent's link carries who they are; the
 * page credits them (phase558).
 */
export function sendLink(target: ShareTarget, onShared?: () => void): void {
	const agentSlug = useAgentStore.getState().agent?.slug;
	// A dismissed sheet resolves; a rejection here is the sheet failing to open,
	// which leaves nothing for the buyer to retry from a toast.
	const content = shareContent(target, agentSlug);
	// Android's sheet takes the link as a message; a `url` alone is shared as nothing.
	void Share.share(
		Platform.OS === "android" ? { message: content.url } : content,
	)
		.then((result) => {
			if (result.action === Share.sharedAction) onShared?.();
		})
		.catch(() => {});
}

export function openShareSheet(
	target: ShareTarget,
	/** It was sent somewhere — not called when the sheet is closed. */
	onShared?: () => void,
): void {
	const shared = usageTarget(target);
	trackUsage({ type: "share", ...shared });
	const sent = () => {
		trackUsage({ type: "share_sent", ...shared });
		onShared?.();
	};
	const agent = useAgentStore.getState().agent;
	if (
		!agent?.canShareVideo ||
		target.kind === "home" ||
		target.kind === "area"
	) {
		sendLink(target, sent);
		return;
	}
	useSharePanel.getState().open(target, sent);
}
