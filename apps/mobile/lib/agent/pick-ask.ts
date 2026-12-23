/**
 * What is asked before a list is closed or deleted, from its own page and
 * from its card on Community Picks (phase1170): the client feels both.
 */
import { Alert } from "react-native";
import type { PickListItem } from "./api";

export const askToClose = (
	pick: Pick<PickListItem, "clientName">,
	close: () => void,
) =>
	Alert.alert(
		"Close this link?",
		`${pick.clientName} will see that the list was closed.`,
		[
			{ text: "Cancel", style: "cancel" },
			{ text: "Close link", style: "destructive", onPress: close },
		],
	);

export const askToDelete = (remove: () => void) =>
	Alert.alert(
		"Delete this list?",
		"The link stops working, and what your client said is gone.",
		[
			{ text: "Cancel", style: "cancel" },
			{ text: "Delete", style: "destructive", onPress: remove },
		],
	);
