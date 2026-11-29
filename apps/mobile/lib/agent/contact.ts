/**
 * Reaching the agent a card credits (phase442): their button under the heart
 * opens the phone's own action sheet — Call and Email, whichever they gave.
 */
import { ActionSheetIOS, Alert, Linking, Platform } from "react-native";
import type { SpotlightBy } from "../feed/card-types";

export function contactAgent(by: SpotlightBy): void {
	const ways = [
		...(by.phone
			? [{ label: `Call ${by.phone}`, url: `tel:${by.phone.replace(/[^\d+]/g, "")}` }]
			: []),
		{ label: `Email ${by.email}`, url: `mailto:${by.email}` },
	];
	const open = (i: number) => {
		const way = ways[i];
		if (way) void Linking.openURL(way.url).catch(() => {});
	};
	const title = by.brokerage ? `${by.name} · ${by.brokerage}` : by.name;
	if (Platform.OS === "ios") {
		ActionSheetIOS.showActionSheetWithOptions(
			{
				title,
				message: "Neighborhood Spotlight",
				options: [...ways.map((w) => w.label), "Cancel"],
				cancelButtonIndex: ways.length,
			},
			open,
		);
		return;
	}
	Alert.alert(title, undefined, [
		...ways.map((w, i) => ({ text: w.label, onPress: () => open(i) })),
		{ text: "Cancel", style: "cancel" as const },
	]);
}
