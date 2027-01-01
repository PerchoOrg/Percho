/**
 * Photos and videos for a message (phase1174; owner, 2026-12-22: 「对话框打开应该
 * 有个加号啥的 可以发送照片视频」): chosen from the library — both at once, six
 * at most, a video a minute at most — put up to where the server says, and
 * named in the message.
 *
 * This half is pure: what a chosen file is sent as, and what is said and drawn
 * of it. The picker and the uploader are `./media-device.ts`.
 */
import {
	MEDIA_MAX_BYTES,
	type MessageMedia,
	VIDEO_MAX_S,
} from "@percho/shared/messages";

export type MediaMime =
	| "image/jpeg"
	| "image/png"
	| "video/mp4"
	| "video/quicktime";

/** One file chosen, still on the phone. */
export type PickedMedia = {
	uri: string;
	kind: "photo" | "video";
	mime: MediaMime;
	width: number | null;
	height: number | null;
	/** A video's length. */
	seconds: number | null;
};

/** Why a chosen file is not sent. */
export type Refusal = "long" | "large";

/** What the picker hands over for one file, as far as it is read here. */
export type Asset = {
	uri: string;
	type?: string | null;
	mimeType?: string;
	width?: number;
	height?: number;
	/** Milliseconds. */
	duration?: number | null;
	fileSize?: number;
};

const size = (n: number | undefined) => (n && n > 0 ? Math.round(n) : null);

/** One chosen file as it is sent, or why it is not. Pure. */
export function shapeAsset(a: Asset): PickedMedia | Refusal {
	if ((a.fileSize ?? 0) > MEDIA_MAX_BYTES) return "large";
	const base = { uri: a.uri, width: size(a.width), height: size(a.height) };
	if (a.type !== "video") {
		return {
			...base,
			kind: "photo",
			mime: a.mimeType === "image/png" ? "image/png" : "image/jpeg",
			seconds: null,
		};
	}
	const seconds = (a.duration ?? 0) / 1000;
	// The picker's length is to the millisecond: a clip cut at a minute may read a little over.
	if (seconds > VIDEO_MAX_S + 0.5) return "long";
	return {
		...base,
		kind: "video",
		mime: a.mimeType === "video/mp4" ? "video/mp4" : "video/quicktime",
		seconds: seconds > 0 ? Math.min(seconds, VIDEO_MAX_S) : null,
	};
}

/** What the message says of one file that is up. */
export type SentMedia = {
	path: string;
	kind: "photo" | "video";
	w: number | null;
	h: number | null;
	s: number | null;
};

/** The chosen files as a conversation draws them while they go: from the phone itself. */
export const localMedia = (items: readonly PickedMedia[]): MessageMedia[] =>
	items.map((i) => ({
		kind: i.kind,
		url: i.uri,
		width: i.width,
		height: i.height,
		seconds: i.seconds,
	}));

/** What is said of the files that were left out. Null when none was. */
export function refusalWords(refused: readonly Refusal[]): string | null {
	if (refused.includes("long")) return "A video can be up to a minute long.";
	if (refused.includes("large")) return "That file is too large to send.";
	return null;
}

/** How wide a message's photos and videos are drawn: a bubble's width, a little under. */
export const MEDIA_WIDE = 236;

/** A picture alone keeps its shape, between a wide strip and a tall card. */
export function aloneHeight(m: Pick<MessageMedia, "width" | "height">): number {
	const shape = m.width && m.height ? m.height / m.width : 0.75;
	return Math.round(MEDIA_WIDE * Math.min(1.33, Math.max(0.56, shape)));
}

/** A video's length as a player writes it: "0:42". */
export const lengthWords = (seconds: number): string => {
	const s = Math.round(seconds);
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
