/**
 * "Photos and videos" in the ＋ of a conversation (phase1174), the buyer's and
 * the agent's alike: choose, draw them on their way from the phone itself, put
 * them up, send the message that names them.
 */
import type { ThreadItem } from "@percho/shared/messages";
import { Alert } from "react-native";
import type { Conversing } from "../../hooks/use-conversation";
import type { Result } from "../agent/api";
import { type SentMedia, localMedia, refusalWords } from "./media";
import { pickMedia, uploadMedia } from "./media-device";

export async function sendMedia<P>(
	c: Conversing<P>,
	/** The message with these files, by this id. */
	post: (id: string, media: SentMedia[]) => Promise<Result<P>>,
	/** The reader's language: the buyer's own, English for an agent. */
	say: (line: string) => string,
): Promise<void> {
	const picked = await pickMedia();
	if (picked.kind === "cancelled") return;
	if (picked.kind === "unavailable") {
		Alert.alert(say("Update the app to send photos and videos."));
		return;
	}
	const refused = refusalWords(picked.refused);
	if (refused) Alert.alert(say(refused));
	const { items } = picked;
	if (items.length === 0) return;
	const went = await c.carry(
		(id): ThreadItem => ({
			kind: "message",
			id,
			mine: true,
			body: "",
			question: null,
			community: null,
			media: localMedia(items),
			at: new Date().toISOString(),
		}),
		async (id) => {
			const sent = await uploadMedia(items);
			return sent
				? post(id, sent)
				: { ok: false, status: 0, error: "upload_failed" };
		},
	);
	if (!went) Alert.alert(say("Something went wrong. Please try again."));
}
