/**
 * The app's call to `/api/mobile/feedback` (phase665) — the "Send feedback"
 * form and a place page's "Something wrong on this page?".
 *
 * Anyone may send. When signed in, the session token goes along and the
 * account's email is the reply address unless another is typed. The app's
 * version, build and iOS version ride along so a problem can be traced to
 * the code that had it.
 */
import Constants from "expo-constants";
import { Platform } from "react-native";
import type { Result } from "../agent/api";
import { uploadImage } from "../agent/device";
import { apiBase } from "../api/base";
import { installId } from "../install-id";
import { supabase } from "../supabase";

export type FeedbackKind = "idea" | "problem" | "question";

export type Screenshot = { uri: string; mime: "image/png" | "image/jpeg" };

export const MAX_SCREENSHOTS = 3;

/** "18.2" on iOS; the build number from app.json. */
function phone(): { appVersion?: string; appBuild?: string; os: string } {
	const version = Constants.expoConfig?.version;
	const build =
		Constants.expoConfig?.ios?.buildNumber ??
		Constants.expoConfig?.android?.versionCode?.toString();
	return {
		...(version ? { appVersion: version } : {}),
		...(build ? { appBuild: build } : {}),
		os: `${Platform.OS === "ios" ? "iOS" : Platform.OS} ${String(Platform.Version)}`.slice(
			0,
			40,
		),
	};
}

/**
 * Send one message, then its screenshots. The message counts as sent once
 * the server has it; a screenshot that fails to upload is reported in
 * `lostShots` and the message still stands.
 */
export async function sendFeedback(f: {
	kind: FeedbackKind;
	body: string;
	/** Typed by someone signed out; omitted when blank. */
	email?: string;
	screen: "you" | "community" | "city";
	communityId?: string;
	cityId?: string;
	screenshots: Screenshot[];
}): Promise<Result<{ lostShots: number }>> {
	const { data } = await supabase()
		.auth.getSession()
		.catch(() => ({ data: { session: null } }));
	const token = data.session?.access_token;
	try {
		const res = await fetch(`${apiBase()}/api/mobile/feedback`, {
			method: "POST",
			headers: {
				...(token ? { Authorization: `Bearer ${token}` } : {}),
				"Content-Type": "application/json",
			},
			body: JSON.stringify({
				installId: await installId(),
				kind: f.kind,
				body: f.body,
				...(f.email ? { email: f.email } : {}),
				screen: f.screen,
				...(f.communityId ? { communityId: f.communityId } : {}),
				...(f.cityId ? { cityId: f.cityId } : {}),
				...phone(),
				screenshots: f.screenshots.map((s) => ({ mime: s.mime })),
			}),
		});
		const json = (await res.json().catch(() => ({}))) as {
			error?: unknown;
			uploads?: { url: string; contentType: string }[];
		};
		// A 502 still saved the message; only its pictures could not be sent.
		if (!res.ok && res.status !== 502) {
			return {
				ok: false,
				status: res.status,
				error: String(json.error ?? res.status),
			};
		}
		const uploads = json.uploads ?? [];
		const arrived = await Promise.all(
			uploads.map((u, i) => {
				const shot = f.screenshots[i];
				return shot
					? uploadImage(u.url, shot.uri, u.contentType)
					: Promise.resolve(false);
			}),
		);
		return {
			ok: true,
			data: {
				lostShots: f.screenshots.length - arrived.filter(Boolean).length,
			},
		};
	} catch {
		return { ok: false, status: 0, error: "offline" };
	}
}
