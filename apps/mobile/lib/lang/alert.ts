/** The system's alert in the buyer's language (phase1123) — `components/Text.tsx`'s rule, for a box the system draws. */
import { tx } from "@percho/shared/lang-tx";
import {
	type AlertButton,
	type AlertOptions,
	Alert as NativeAlert,
} from "react-native";
import { useLangStore } from "../../state/lang";
import { servedIn } from "./served";

/** A line in the buyer's language, outside a component. */
export function say(line: string): string {
	const { lang } = useLangStore.getState();
	return tx(line, lang, servedIn(lang));
}

export const Alert = {
	alert(
		title: string,
		message?: string,
		buttons?: AlertButton[],
		options?: AlertOptions,
	): void {
		NativeAlert.alert(
			say(title),
			message && say(message),
			buttons?.map((b) => (b.text ? { ...b, text: say(b.text) } : b)),
			options,
		);
	},
};
