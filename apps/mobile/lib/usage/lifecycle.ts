/**
 * App open / put away, as usage events (phase586) — the two a return rate and
 * a session length are computed from. Putting the app away also drains the
 * queue: a short visit never reaches the 20-event threshold, and without this
 * its events would sit on the phone until the next launch — or for good, if
 * there is none, which is exactly the visitor worth knowing about.
 */
import Constants from "expo-constants";
import * as Updates from "expo-updates";
import { AppState } from "react-native";
import { useEventQueue } from "../../state/event-queue";
import { restarted } from "../updates/restarted";
import { trackUsage } from "./track";

function opened(started: boolean): void {
	trackUsage({
		type: "app_open",
		// Started over for an update, nobody opened it (phase1654).
		cold: started && !restarted,
		version: Constants.expoConfig?.version ?? null,
		runtime: Updates.runtimeVersion ?? null,
		updateId: Updates.updateId ?? null,
		...(started && restarted ? { updated: true } : {}),
	});
}

/** Call once, from the root layout. Returns the unsubscribe. */
export function startUsageLifecycle(): () => void {
	let activeSince: number | null = Date.now();
	opened(true);
	const sub = AppState.addEventListener("change", (state) => {
		if (state === "active" && activeSince == null) {
			activeSince = Date.now();
			opened(false);
		} else if (state === "background" && activeSince != null) {
			trackUsage({
				type: "app_background",
				activeMs: Date.now() - activeSince,
			});
			activeSince = null;
			void useEventQueue.getState().drain();
		}
	});
	return () => sub.remove();
}
