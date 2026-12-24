/**
 * Pushes (phase945) — the pure part: which APNs host a build's tokens belong
 * to, the channel an Android phone shows them in, and which screen a tapped
 * notification opens. See `device.ts`.
 */

export type ApnsEnvironment = "sandbox" | "production";

/**
 * The APNs host this build's tokens are for, from the `aps-environment` of the
 * provisioning profile it was signed with (expo-application reads it, as
 * expo-notifications does for Expo's own tokens). Only a build signed for
 * development (`expo run:ios` with a development profile) says
 * `development`: sandbox. An ad hoc build (EAS `distribution: internal`,
 * the dev client included) says `production`, and TestFlight and the App
 * Store strip the profile, which reads as no value: production both.
 *
 * Not `__DEV__` or the EAS profile name: the dev client is a development
 * build in JS terms but is signed ad hoc or for the store, and Apple answers
 * its tokens on the production host only.
 */
export function apnsEnvironment(
	apsEnvironment: string | null | undefined,
): ApnsEnvironment {
	return apsEnvironment === "development" ? "sandbox" : "production";
}

/**
 * The Android notification channel every push is shown in. The server names
 * it in each message (`FCM_CHANNEL_ID` in `apps/web/lib/push/fcm-payload.ts`):
 * the two must stay the same word, or a push falls into expo-notifications'
 * own fallback channel.
 */
export const PUSH_CHANNEL_ID = "default";
/** What Android's Settings call the channel; the one line of it a person reads. */
export const PUSH_CHANNEL_NAME = "Messages and new homes";

/**
 * How a notification that arrives with the app open is shown: as a banner, and
 * in the list. An iPhone shows it quietly. An Android phone cannot:
 * expo-notifications marks a notification that may not sound as silent
 * (`ExpoNotificationBuilder.applySoundsAndVibrations`), and Android gives a
 * silent one no banner — it only went into the shade. So there it sounds, as
 * the same push does when the app is closed.
 */
export function foregroundPush(os: string): {
	shouldShowBanner: boolean;
	shouldShowList: boolean;
	shouldPlaySound: boolean;
	shouldSetBadge: boolean;
} {
	return {
		shouldShowBanner: true,
		shouldShowList: true,
		shouldPlaySound: os === "android",
		shouldSetBadge: false,
	};
}

/** A notification of the app's own making, as expo-notifications takes one. */
export interface ForegroundNotice {
	identifier: string;
	content: { title: string; body: string; data: { path?: string } };
	trigger: { channelId: string };
}

/**
 * An Android push that came with the app open, as the notification the app
 * then shows itself; null for anything that is not one.
 *
 * The server's push is data alone, and expo-notifications draws one of those
 * only while the app is NOT on screen. With the app open it hands the message
 * to JS and shows nothing (`NotificationsHandler.onNotificationReceived`
 * leaves a data-only one out, "for consistency with iOS"). So the same title,
 * line and path are shown from here, in the same channel, and a tap on it is
 * read as any other.
 *
 * A notification the app made is not a push, and comes back null: showing it
 * must not show it again.
 */
export function foregroundNotice(request: {
	identifier: string;
	trigger: object | null;
	content: { data?: unknown };
}): ForegroundNotice | null {
	const trigger: { type?: unknown } | null = request.trigger;
	if (trigger?.type !== "push") return null;
	const data = request.content.data;
	if (!data || typeof data !== "object") return null;
	const { title, message, path } = data as {
		title?: unknown;
		message?: unknown;
		path?: unknown;
	};
	if (typeof title !== "string" || typeof message !== "string") return null;
	if (title === "" && message === "") return null;
	return {
		identifier: request.identifier,
		content: {
			title,
			body: message,
			data: typeof path === "string" ? { path } : {},
		},
		trigger: { channelId: PUSH_CHANNEL_ID },
	};
}

/** The screens a push may open, as expo-router takes them. */
export type PushHref =
	| { pathname: "/agent/picks/send"; params: { id: string } }
	| { pathname: "/agent/picks/[id]"; params: { id: string } }
	| { pathname: "/picks/[code]"; params: { code: string } }
	| { pathname: "/messages/[id]"; params: { id: string } }
	| { pathname: "/agent/clients/[id]"; params: { id: string } };

const SEND = /^\/agent\/picks\/send\?id=([0-9a-zA-Z-]+)$/;
/** A client sent their shortlist (phase1063): the list itself, with what they said. */
const LIST = /^\/agent\/picks\/([0-9a-f]{8}-[0-9a-f-]{27})$/;
const PICKS = /^\/picks\/([0-9a-zA-Z]+)$/;
/** A message (phase1137): the buyer's conversation, or the agent's client. */
const THREAD = /^\/messages\/([0-9a-f]{8}-[0-9a-f-]{27})$/;
const CLIENT = /^\/agent\/clients\/([0-9a-f]{8}-[0-9a-f-]{27})$/;

/**
 * The screen for a notification's data (`{ path }`, put there by
 * `apps/web/lib/push/payload.ts` for an iPhone and by `fcm-payload.ts` for an
 * Android phone); null for anything else, which opens the app where it was.
 * Only the paths the server sends are taken.
 *
 * On Android the server sends data alone and the app draws the notification
 * in every state. Drawn with the app closed, its data is the message's own:
 * `path` beside the `title`, `message` and `channelId` it was drawn from
 * (expo-notifications' `NotificationSerializer`). Drawn with the app open
 * (`foregroundNotice`), it is `path` alone. A push with a `notification`
 * block — Firebase's console sends those — is drawn by Firebase when the app
 * is closed, and its tap brings the same keys among Firebase's own
 * (`google.message_id`, `from`, …). `path` is at the top of all three, so one
 * reading serves both systems.
 */
export function notificationHref(data: unknown): PushHref | null {
	if (!data || typeof data !== "object") return null;
	const path = (data as { path?: unknown }).path;
	if (typeof path !== "string") return null;
	const send = SEND.exec(path);
	if (send?.[1])
		return { pathname: "/agent/picks/send", params: { id: send[1] } };
	const list = LIST.exec(path);
	if (list?.[1])
		return { pathname: "/agent/picks/[id]", params: { id: list[1] } };
	const picks = PICKS.exec(path);
	if (picks?.[1])
		return { pathname: "/picks/[code]", params: { code: picks[1] } };
	const thread = THREAD.exec(path);
	if (thread?.[1])
		return { pathname: "/messages/[id]", params: { id: thread[1] } };
	const client = CLIENT.exec(path);
	if (client?.[1])
		return { pathname: "/agent/clients/[id]", params: { id: client[1] } };
	return null;
}
