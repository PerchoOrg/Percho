/**
 * Reaching the agent a card credits (phase442): their button under the heart
 * opens the sheet that writes to them (`app/ask.tsx`, phase1137), about the
 * community it was tapped on. An agent the server sent without an id (a card
 * kept from before) gets the phone's own action sheet, as until then — Call
 * and Email, whichever they gave. On Android, which has no action sheet, the
 * app's own menu at the foot of the screen.
 */
import { router } from "expo-router";
import { ActionSheetIOS, Linking, Platform } from "react-native";
import { type AskPlace, useAskStore } from "../../state/ask";
import { useMenu } from "../../state/menu";
import type { SpotlightBy } from "../feed/card-types";
import { say } from "../lang/alert";

/** The community a button is on, as the sheet names it. */
export function askPlace(c: {
	id: string;
	name: string;
	city?: string | null;
	state?: string | null;
	heroUrl?: string | null;
}): AskPlace {
	return {
		id: c.id,
		name: c.name,
		where: [c.city, c.state].filter(Boolean).join(", "),
		cover: c.heroUrl ?? null,
	};
}

export const callAgent = (phone: string) =>
	void Linking.openURL(`tel:${phone.replace(/[^\d+]/g, "")}`).catch(() => {});

export const emailAgent = (email: string) =>
	void Linking.openURL(`mailto:${email}`).catch(() => {});

export function contactAgent(by: SpotlightBy, place: AskPlace | null): void {
	if (by.agentId) {
		useAskStore.getState().ask({ ...by, agentId: by.agentId }, place);
		router.push("/ask");
		return;
	}
	const ways = [
		...(by.phone
			? [{ label: `Call ${by.phone}`, go: () => callAgent(by.phone ?? "") }]
			: []),
		{ label: `Email ${by.email}`, go: () => emailAgent(by.email) },
	];
	const open = (i: number) => ways[i]?.go();
	const title = by.brokerage ? `${by.name} · ${by.brokerage}` : by.name;
	if (Platform.OS === "ios") {
		ActionSheetIOS.showActionSheetWithOptions(
			{
				title,
				options: [...ways.map((w) => say(w.label)), say("Cancel")],
				cancelButtonIndex: ways.length,
			},
			open,
		);
		return;
	}
	// Android's own stand-in for the action sheet (`state/menu.ts`).
	useMenu.getState().open(
		ways.map((w) => ({ label: say(w.label), go: w.go })),
		say("Cancel"),
		title,
	);
}
