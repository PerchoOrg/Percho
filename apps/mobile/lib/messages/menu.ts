/**
 * Report and Block, at the foot of the page of the person behind a
 * conversation (`PersonPage`, phase1662; in a "…" over it since phase1137),
 * and a short menu of choices. `say` puts a line in the reader's language — an
 * agent's screens leave it as it is.
 */
import { ActionSheetIOS, Alert, Platform } from "react-native";
import { useMenu } from "../../state/menu";
import type { Result } from "../agent/api";
import type { ThreadAction } from "./api";
import { messageProblem } from "./api";

type Say = (line: string) => string;

export type MenuItem = {
	label: string;
	go: () => void;
	destructive?: boolean;
};

export function openMenu(items: readonly MenuItem[], say: Say): void {
	// Android has no action sheet, and its Alert holds three buttons.
	if (Platform.OS === "android") {
		useMenu.getState().open(
			items.map((i) => ({ ...i, label: say(i.label) })),
			say("Cancel"),
		);
		return;
	}
	ActionSheetIOS.showActionSheetWithOptions(
		{
			options: [...items.map((i) => say(i.label)), say("Cancel")],
			cancelButtonIndex: items.length,
			destructiveButtonIndex: items.flatMap((x, i) =>
				x.destructive ? [i] : [],
			),
		},
		(i) => items[i]?.go(),
	);
}

/** Report and Block, each asked about once before it is done. */
export function safetyItems(p: {
	/** "Vivian" */
	name: string;
	blockedByMe: boolean;
	act: (action: ThreadAction) => Promise<Result<unknown>>;
	say: Say;
}): MenuItem[] {
	const { name, act, say } = p;
	const run = async (action: ThreadAction) => {
		const r = await act(action);
		if (!r.ok) Alert.alert(say(messageProblem(r)));
		else if (action === "report")
			Alert.alert(say("Sent. Percho will look at it."));
	};
	const ask = (
		title: string,
		what: string,
		label: string,
		action: ThreadAction,
	) =>
		Alert.alert(say(title), say(what), [
			{ text: say("Cancel"), style: "cancel" },
			{ text: say(label), style: "destructive", onPress: () => run(action) },
		]);
	return [
		{
			label: "Report",
			go: () =>
				ask(
					`Report ${name}?`,
					"Percho will read the last messages here.",
					"Report",
					"report",
				),
		},
		p.blockedByMe
			? { label: `Unblock ${name}`, go: () => void run("unblock") }
			: {
					label: `Block ${name}`,
					destructive: true,
					go: () =>
						ask(
							`Block ${name}?`,
							"Neither of you can send messages here until you unblock.",
							"Block",
							"block",
						),
				},
	];
}
