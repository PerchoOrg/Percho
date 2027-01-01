/**
 * Pushes on this phone (phase945). Owner, 2026-12-10: 「watch for new home
 * 可以有app提示」, then 「做…之前的一个n 关于notification」 — the new homes a
 * Community Picks list finds come to the phone: the agent's, for a list they
 * follow, and the buyer's, for a list they follow or opened here.
 *
 *   · `askForPush` — iOS asks "Allow notifications?" once, so it is asked at
 *     a moment it makes sense, never on launch: an agent turning on "Tell me
 *     about new homes" or finishing Send picks, a buyer opening their picks
 *     or turning on "Get notified" under a message they sent (phase1137), and
 *     either of them with the first message they open (phase1657).
 *   · `registerPushIfAllowed` — the phone's NATIVE APNs token (Percho sends
 *     to Apple itself, `apps/web/lib/push/apns.ts`; not Expo's push token)
 *     goes to `/api/mobile/push-device` for whoever is signed in, with the
 *     APNs host its build answers on (`rules.ts`). Again at every start
 *     signed in, as tokens can change.
 *
 *     An Android phone does the same with its native FCM registration token
 *     (Percho sends to Google itself, `apps/web/lib/push/fcm.ts`), always as
 *     `production`: FCM has no sandbox. See `pushable` for what it needs
 *     first.
 *   · `forgetPushDevice` — on sign-out, so the next account on this phone
 *     does not get the last one's pushes.
 *   · `routeNotifications` — a tapped push opens its screen, from a cold
 *     start too, and one that arrives with the app open shows as a banner.
 *     On Android the app draws every push itself: the server sends data
 *     alone (`fcm-payload.ts` says why). expo-notifications' messaging
 *     service makes the notification from it while the app is not on screen;
 *     with the app open it is made here (`foregroundNotice` in `rules.ts`).
 *
 * expo-notifications and expo-application are NATIVE modules a build made
 * before phase945 (the store builds up to 1.1.4 (33), the dev client
 * 1.1.2 (23)) does not have: they are loaded lazily and guarded, the way
 * `lib/open-link.ts` loads the in-app browser, and on such a build all of
 * this quietly does nothing.
 *
 * The native side is looked for BEFORE the import (phase991): in a
 * development build Metro shows a module that throws while it loads as a red
 * screen even when the import's promise is caught, and dev client 1.1.2 (23)
 * opened on "Cannot find native module 'ExpoPushTokenManager'".
 *
 * An Android build made without Firebase (no `google-services.json`) has the
 * modules and no token to give: `getDevicePushTokenAsync` throws there. That
 * is caught, and such a build neither asks nor registers.
 */
import { requireOptionalNativeModule } from "expo";
import type * as NotificationsModule from "expo-notifications";
import { Platform } from "react-native";
import { apiBase } from "../api/base";
import { readsAreOld } from "../one-ask";
import { supabase } from "../supabase";
import { restarted } from "../updates/restarted";
import {
	PUSH_CHANNEL_ID,
	PUSH_CHANNEL_NAME,
	type PushHref,
	apnsEnvironment,
	foregroundNotice,
	foregroundPush,
	notificationHref,
} from "./rules";

type Notifications = typeof NotificationsModule;

let loading: Promise<Notifications | null> | null = null;

/** The module, or null on a build without it (or off a phone). */
function native(): Promise<Notifications | null> {
	if (Platform.OS !== "ios" && Platform.OS !== "android")
		return Promise.resolve(null);
	if (!requireOptionalNativeModule("ExpoPushTokenManager"))
		return Promise.resolve(null);
	loading ??= import("expo-notifications").then(
		(m) => m,
		() => null,
	);
	return loading;
}

/**
 * The module once this phone can be pushed to. An iPhone can as soon as the
 * module is there. An Android phone needs two things more:
 *
 *   · its notification channel, made BEFORE the question and before the token
 *     is read (expo-notifications' own order for Android 13 and later). High
 *     importance, so a push shows over the screen as an iPhone's banner does.
 *     Making it again changes nothing a person has set.
 *   · a token to register. A build made without Firebase has none, and is
 *     found out here — before the question — so it never asks "Allow
 *     notifications?" for pushes that cannot come.
 */
async function pushable(): Promise<Notifications | null> {
	const N = await native();
	if (!N || Platform.OS !== "android") return N;
	try {
		await N.setNotificationChannelAsync(PUSH_CHANNEL_ID, {
			name: PUSH_CHANNEL_NAME,
			importance: N.AndroidImportance.HIGH,
		});
		await N.getDevicePushTokenAsync();
		return N;
	} catch {
		return null;
	}
}

/** `aps-environment` of the profile this build was signed with, if any. */
async function apsEnvironment(): Promise<string | null> {
	if (!requireOptionalNativeModule("ExpoApplication")) return null;
	try {
		const app = await import("expo-application");
		return await app.getIosPushNotificationServiceEnvironmentAsync();
	} catch {
		return null;
	}
}

const deviceUrl = () => `${apiBase()}/api/mobile/push-device`;

async function accessToken(): Promise<string | null> {
	const { data } = await supabase()
		.auth.getSession()
		.catch(() => ({ data: { session: null } }));
	return data.session?.access_token ?? null;
}

/** The token this phone last registered, for forgetting it on sign-out. */
let registered: string | null = null;

async function register(N: Notifications): Promise<void> {
	const session = await accessToken();
	if (!session) return;
	const device = await N.getDevicePushTokenAsync();
	if (typeof device.data !== "string" || device.data.length === 0) return;
	const android = Platform.OS === "android";
	const res = await fetch(deviceUrl(), {
		method: "POST",
		headers: {
			Authorization: `Bearer ${session}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify({
			token: device.data,
			// FCM has one host, so an Android phone is always production.
			environment: android
				? "production"
				: apnsEnvironment(await apsEnvironment()),
			platform: android ? "android" : "ios",
		}),
	});
	if (res.ok) registered = device.data;
}

/**
 * Ask to send notifications, if iOS still lets the app ask, then register.
 * Asked once: after an answer iOS shows no prompt again, and a "no" is left
 * alone (Settings is where it changes).
 *
 * The same on Android: 13 and later show the system's question, and stop
 * showing it after a second "no"; before 13 there is no question and the
 * phone registers straight away.
 */
export async function askForPush(): Promise<void> {
	try {
		const N = await pushable();
		if (!N) return;
		let perm = await N.getPermissionsAsync();
		if (!perm.granted && perm.canAskAgain) {
			perm = await N.requestPermissionsAsync({
				ios: { allowAlert: true, allowSound: true, allowBadge: false },
			});
		}
		if (perm.granted) await register(N);
	} catch {
		// No native module, no network: nothing to do, nothing to show.
	}
}

/**
 * `askForPush`, for a moment that comes again and again — a message opened
 * (phase1657). Only a phone that was never asked is: an Android one could be
 * asked a second time after a "no", and would be at the next message.
 */
export async function askForPushOnce(): Promise<void> {
	try {
		const N = await pushable();
		if (!N) return;
		const { status } = await N.getPermissionsAsync();
		if (status === N.PermissionStatus.UNDETERMINED) await askForPush();
	} catch {
		// As above.
	}
}

/**
 * How notifications stand on this phone: on, never asked for, or turned down —
 * which only Settings changes. Null on a build that cannot be pushed to.
 */
export type PushState = "on" | "ask" | "off";

export async function pushState(): Promise<PushState | null> {
	try {
		const N = await pushable();
		if (!N) return null;
		const perm = await N.getPermissionsAsync();
		return perm.granted ? "on" : perm.canAskAgain ? "ask" : "off";
	} catch {
		return null;
	}
}

/** Whether iOS would still show its question: not answered, on a build that can. */
export const canAskForPush = async (): Promise<boolean> =>
	(await pushState()) === "ask";

/** Register again when notifications are allowed and someone is signed in. */
export async function registerPushIfAllowed(): Promise<void> {
	try {
		const N = await pushable();
		if (!N) return;
		const perm = await N.getPermissionsAsync();
		if (perm.granted) await register(N);
	} catch {
		// As above.
	}
}

/**
 * Forget this phone for the account signing out. Call BEFORE the session is
 * cleared: it reads the token now and sends without waiting, so sign-out
 * never hangs on the network.
 */
export async function forgetPushDevice(): Promise<void> {
	const token = registered;
	if (!token) return;
	const session = await accessToken();
	registered = null;
	if (!session) return;
	void fetch(deviceUrl(), {
		method: "DELETE",
		headers: {
			Authorization: `Bearer ${session}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify({ token }),
	}).catch(() => {});
}

/** The response already acted on: a cold start's is read again on a remount. */
let opened: string | null = null;

/**
 * Open the screen of a tapped notification with `go`, the one that started
 * the app included. Answers the way to stop listening.
 */
export async function routeNotifications(
	go: (href: PushHref) => void,
): Promise<() => void> {
	try {
		const N = await native();
		if (!N) return () => {};
		// A push that arrives with the app open shows as a banner. What it
		// tells of is on the server already: the lists the tabs keep are read
		// again when next asked for, however lately they were read (phase1601).
		N.setNotificationHandler({
			handleNotification: async () => {
				readsAreOld();
				return foregroundPush(Platform.OS);
			},
		});
		// On Android expo-notifications shows no data-only push while the app
		// is open, and the server's are all that: the app shows it itself, and
		// the handler above then gives it its banner (`foregroundNotice`).
		const shown =
			Platform.OS === "android"
				? N.addNotificationReceivedListener((n) => {
						const notice = foregroundNotice(n.request);
						if (notice)
							void N.scheduleNotificationAsync(notice).catch(() => {});
					})
				: null;
		const open = (r: NotificationsModule.NotificationResponse | null) => {
			if (!r) return;
			const id = r.notification.request.identifier;
			if (id === opened) return;
			opened = id;
			const href = notificationHref(r.notification.request.content.data);
			if (href) go(href);
		};
		const sub = N.addNotificationResponseReceivedListener(open);
		// Started over for an update, the last one tapped was opened before it.
		if (!restarted) open(await N.getLastNotificationResponseAsync());
		return () => {
			sub.remove();
			shown?.remove();
		};
	} catch {
		return () => {};
	}
}
