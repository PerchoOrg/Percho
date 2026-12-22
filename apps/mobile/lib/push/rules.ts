/**
 * Pushes (phase945) — the pure part: which APNs host a build's tokens belong
 * to, and which screen a tapped notification opens. See `device.ts`.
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
/** A message (phase1136): the buyer's conversation, or the agent's client. */
const THREAD = /^\/messages\/([0-9a-f]{8}-[0-9a-f-]{27})$/;
const CLIENT = /^\/agent\/clients\/([0-9a-f]{8}-[0-9a-f-]{27})$/;

/**
 * The screen for a notification's data (`{ path }`, put there by
 * `apps/web/lib/push/payload.ts`); null for anything else, which opens the
 * app where it was. Only the paths the server sends are taken.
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
