/**
 * Picked photos and videos → what the server is told about each (phase426).
 * Pure, so it is tested without a phone.
 *
 * The limits mirror `apps/web/lib/zod/agent-films.ts`: the server refuses
 * the same things, but saying so here means a too-long video is named before
 * anything is uploaded rather than failing the whole batch.
 */
import type { NewMedia } from "./api";

export const PHOTO_MAX_BYTES = 31_457_280;
export const VIDEO_MAX_BYTES = 200 * 1024 * 1024;
export const VIDEO_MAX_SECONDS = 300;
const PHOTO_MIME = new Set([
	"image/jpeg",
	"image/png",
	"image/heic",
	"image/webp",
]);

/** The fields of an image-picker asset this module reads. */
export type PickedAsset = {
	uri: string;
	type?: string | null;
	mimeType?: string | null;
	fileSize?: number | null;
	/** Milliseconds, for a video. */
	duration?: number | null;
	width: number;
	height: number;
};

/** Where and when the photo library says it was taken. */
export type Taken = {
	lat: number | null;
	lng: number | null;
	at: string | null;
};

/**
 * Where and when, from the photo library's asset info. iOS hands the
 * coordinates over as STRINGS ("34.0311" — `exportLocation` in
 * expo-media-library's MediaLibraryUtilities.swift). Sent on as they were,
 * every point failed the server's number check and every pick read as
 * "no location" (phase432); they are parsed here and anything that is not
 * a real coordinate is dropped.
 */
export function takenFromInfo(info: {
	location?: { latitude?: unknown; longitude?: unknown } | null;
	creationTime?: number | null;
}): Taken {
	const lat = Number(info.location?.latitude);
	const lng = Number(info.location?.longitude);
	const located =
		info.location != null &&
		Number.isFinite(lat) &&
		Number.isFinite(lng) &&
		Math.abs(lat) <= 90 &&
		Math.abs(lng) <= 180 &&
		!(lat === 0 && lng === 0);
	return {
		lat: located ? lat : null,
		lng: located ? lng : null,
		at: info.creationTime ? new Date(info.creationTime).toISOString() : null,
	};
}

/** The GPS part of a picked image's EXIF, whichever shape the picker gave it in. */
export function gpsOf(
	exif: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
	if (!exif) return null;
	const nested = exif["{GPS}"];
	if (nested && typeof nested === "object")
		return nested as Record<string, unknown>;
	const flat = Object.fromEntries(
		Object.entries(exif).filter(([k]) => k.startsWith("GPS")),
	);
	return Object.keys(flat).length ? flat : null;
}

/**
 * Where and when, from the file's own EXIF — the fallback when the photo
 * library gives no location. iOS nests GPS under "{GPS}" with Latitude /
 * LatitudeRef; other writers use flat GPSLatitude / GPSLatitudeRef. A
 * southern or western Ref makes the value negative.
 */
export function takenFromExif(
	exif: Record<string, unknown> | null | undefined,
): Taken {
	const g = gpsOf(exif);
	const num = (v: unknown) => (typeof v === "number" ? v : Number(v));
	const lat0 = num(g?.Latitude ?? g?.GPSLatitude);
	const lng0 = num(g?.Longitude ?? g?.GPSLongitude);
	const latRef = String(
		g?.LatitudeRef ?? g?.GPSLatitudeRef ?? "N",
	).toUpperCase();
	const lngRef = String(
		g?.LongitudeRef ?? g?.GPSLongitudeRef ?? "E",
	).toUpperCase();
	const lat = latRef === "S" ? -Math.abs(lat0) : lat0;
	const lng = lngRef === "W" ? -Math.abs(lng0) : lng0;
	const exifObj = (exif?.["{Exif}"] ?? exif) as
		| Record<string, unknown>
		| undefined;
	const raw = exifObj?.DateTimeOriginal;
	const m =
		typeof raw === "string"
			? raw.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/)
			: null;
	// EXIF time has no zone; it is read as the phone's local time.
	const at = m
		? (() => {
				const [y, mo, d, h, mi, se] = m.slice(1, 7).map(Number);
				return new Date(y ?? 0, (mo ?? 1) - 1, d, h, mi, se).toISOString();
			})()
		: null;
	const ok =
		Number.isFinite(lat) &&
		Number.isFinite(lng) &&
		Math.abs(lat) <= 90 &&
		Math.abs(lng) <= 180 &&
		!(lat === 0 && lng === 0);
	return { lat: ok ? lat : null, lng: ok ? lng : null, at };
}

export type Shaped =
	| { ok: true; uri: string; item: NewMedia }
	| { ok: false; reason: string };

export function shape(asset: PickedAsset, taken: Taken): Shaped {
	const where = {
		takenAt: taken.at,
		lat: taken.lat,
		lng: taken.lng,
		width: asset.width || null,
		height: asset.height || null,
	};
	const bytes = asset.fileSize ?? 0;
	if (bytes <= 0) return { ok: false, reason: "Couldn’t read this file" };

	if (asset.type === "video") {
		const durationS = (asset.duration ?? 0) / 1000;
		if (durationS <= 0)
			return { ok: false, reason: "Couldn’t read this video" };
		if (durationS > VIDEO_MAX_SECONDS)
			return { ok: false, reason: "Videos can be up to 5 minutes" };
		if (bytes > VIDEO_MAX_BYTES)
			return {
				ok: false,
				reason: "This video is too large — try a shorter one",
			};
		return {
			ok: true,
			uri: asset.uri,
			item: { kind: "video", bytes, durationS, ...where },
		};
	}

	const mime = asset.mimeType ?? "image/jpeg";
	if (!PHOTO_MIME.has(mime))
		return {
			ok: false,
			reason: "This kind of file isn’t a photo Percho can use",
		};
	if (bytes > PHOTO_MAX_BYTES)
		return { ok: false, reason: "This photo is too large" };
	return {
		ok: true,
		uri: asset.uri,
		item: { kind: "photo", mime, bytes, ...where },
	};
}

/** The points to ask "where is this?" with: every item that has a location. */
export function pointsOf(
	items: readonly NewMedia[],
): { lat: number; lng: number }[] {
	return items.flatMap((i) =>
		i.lat != null && i.lng != null ? [{ lat: i.lat, lng: i.lng }] : [],
	);
}
