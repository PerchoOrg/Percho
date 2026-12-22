/**
 * Push notifications are not in this build (1.1.4 / 33): it has no
 * `expo-notifications` module. The same calls as main's `lib/push/device.ts`,
 * doing nothing, so main's screens run here unchanged.
 */
import type { Href } from "expo-router";

export type PushHref = Href;

export async function askForPush(): Promise<void> {}

export async function canAskForPush(): Promise<boolean> {
	return false;
}

export async function registerPushIfAllowed(): Promise<void> {}

export async function forgetPushDevice(): Promise<void> {}

export async function routeNotifications(
	_go: (href: PushHref) => void,
): Promise<() => void> {
	return () => {};
}
