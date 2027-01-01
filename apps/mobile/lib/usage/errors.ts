/**
 * What breaks on a phone, as an `app_error` event (phase1614): a page that
 * would not draw (`components/PageGuard.tsx`), and any error nothing caught.
 * Until now a fault on somebody's phone reached us only if they wrote in.
 *
 * It goes the way every event does, by the queue on the device, so an error
 * that closes the app is sent when it is next opened. Only JavaScript's: a
 * fault in native code is Apple's to tell, in App Store Connect.
 */
import Constants from "expo-constants";
import * as Updates from "expo-updates";
import { errorFields } from "./error-fields";
import { trackUsage } from "./track";

/** Each fault once a launch: one thrown on every frame would push everything else off the queue. */
const told = new Set<string>();

export function reportError(
	error: unknown,
	at: { fatal: boolean; screen?: string },
): void {
	const fields = errorFields(error);
	const key = `${fields.name}: ${fields.message}`;
	if (told.has(key)) return;
	told.add(key);
	trackUsage({
		type: "app_error",
		...fields,
		fatal: at.fatal,
		screen: at.screen ?? null,
		version: Constants.expoConfig?.version ?? null,
		updateId: Updates.updateId ?? null,
	});
}

/** How long the queue is given to reach the disk before the app goes down. */
const SAVE_MS = 400;

/** Call once, from the root layout. In development the red screen says it already. */
export function installErrorReports(): void {
	if (__DEV__) return;
	const before = ErrorUtils.getGlobalHandler();
	ErrorUtils.setGlobalHandler((error, isFatal) => {
		reportError(error, { fatal: isFatal === true });
		if (isFatal) setTimeout(() => before(error, isFatal), SAVE_MS);
		else before(error, isFatal);
	});
}
