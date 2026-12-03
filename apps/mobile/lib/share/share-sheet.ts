/**
 * Opens the iOS share sheet for a community or city (phase335). Kept apart
 * from `share-link.ts` so that file's tests never load react-native.
 */
import { ActionSheetIOS, Share } from "react-native";
import { useAgentStore } from "../../state/agent";
import { trackUsage } from "../usage/track";
import { type ShareTarget, shareContent } from "./share-link";
import { shareVideo } from "./share-video";

export function openShareSheet(
	target: ShareTarget,
	/** The buyer sent it somewhere — not called when they close the sheet. */
	onShared?: () => void,
): void {
	// A dismissed sheet resolves; a rejection here is the sheet failing to open,
	// which leaves nothing for the buyer to retry from a toast.
	// An agent's link carries who they are; the page shows their card (phase558).
	const agent = useAgentStore.getState().agent;
	const agentSlug = agent?.slug;
	const shared = {
		kind: target.kind,
		target: target.kind === "home" ? target.id : target.slug,
	};
	trackUsage({ type: "share", ...shared });
	const sent = () => {
		trackUsage({ type: "share_sent", ...shared });
		onShared?.();
	};
	const link = () =>
		void Share.share(shareContent(target, agentSlug))
			.then((result) => {
				if (result.action === Share.sharedAction) sent();
			})
			.catch(() => {});
	// An agent switched on for it chooses first: the link, or the film as a
	// file for the apps that take no link (phase592). Never a home's film.
	if (!agent?.canShareVideo || target.kind === "home") {
		link();
		return;
	}
	const video = { kind: target.kind, slug: target.slug };
	ActionSheetIOS.showActionSheetWithOptions(
		{
			options: ["Share link", "Share video", "Cancel"],
			cancelButtonIndex: 2,
			message: "Instagram and Rednote take the video, not a link.",
		},
		(picked) => {
			if (picked === 0) link();
			if (picked === 1) void shareVideo(video, sent);
		},
	);
}
