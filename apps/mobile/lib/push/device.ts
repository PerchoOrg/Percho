/**
 * Push notifications are not in this build (1.1.4 (33) and older): it has no
 * `expo-notifications` module. The same calls as main's `lib/push/device.ts`,
 * doing nothing, so main's screens run here unchanged.
 */
import type { PushHref } from "./rules";

export type PushState = "on" | "ask" | "off";

export async function askForPush(): Promise<void> {}

export async function askForPushOnce(): Promise<void> {}

export async function pushState(): Promise<PushState | null> {
	return null;
}

export const canAskForPush = async (): Promise<boolean> => false;

export async function registerPushIfAllowed(): Promise<void> {}

export async function forgetPushDevice(): Promise<void> {}

export async function routeNotifications(
	_go: (href: PushHref) => void,
): Promise<() => void> {
	return () => {};
}
