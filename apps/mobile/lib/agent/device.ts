/**
 * The phone's side of a Spotlight (phase426): pick photos and videos from the
 * library, read where each was taken, and upload them.
 *
 * Three NATIVE modules do this — expo-image-picker, expo-media-library and
 * expo-file-system — and builds made before phase426 (the dev client 1.1.1
 * (21), the store builds up to 1.1.1 (20)) do not have them. They are loaded
 * lazily and guarded, the way `lib/open-link.ts` loads the in-app browser:
 * on an older build `pickMaterial` answers `unavailable` and the screen says
 * the app needs updating, instead of the app crashing on launch.
 */
import type { NewMedia, UploadTarget } from "./api";
import {
	type PickedAsset,
	type Shaped,
	type Taken,
	gpsOf,
	shape,
	takenFromExif,
	takenFromInfo,
} from "./material";

export type Picked =
	| {
			kind: "picked";
			items: { uri: string; item: NewMedia }[];
			refused: string[];
			/** One line per picked item: what the library and the file said. Dev builds show it. */
			debug: string[];
	  }
	| { kind: "cancelled" }
	| { kind: "no_permission" }
	| { kind: "unavailable" };

const NOWHERE: Taken = { lat: null, lng: null, at: null };

/**
 * Where and when the library says an asset was taken. Needs photo-library
 * access; without it — or for a file that came from another app and carries
 * no location — the item is simply unlocated.
 */
async function takenOf(
	assetId: string | null | undefined,
): Promise<{ taken: Taken; note: string }> {
	if (!assetId) return { taken: NOWHERE, note: "assetId=null" };
	try {
		const library = await import("expo-media-library/legacy");
		// Resolves null for an asset the app may not see (limited access).
		const info = await library.getAssetInfoAsync(assetId);
		if (!info)
			return { taken: NOWHERE, note: `asset ${assetId.slice(0, 8)} info=null` };
		return {
			taken: takenFromInfo(info),
			note: `asset ${assetId.slice(0, 8)} location=${JSON.stringify(info.location ?? null)} created=${info.creationTime ?? "?"}`,
		};
	} catch (err) {
		return {
			taken: NOWHERE,
			note: `asset ${assetId.slice(0, 8)} error=${(err as Error).message}`,
		};
	}
}

export async function pickMaterial(limit: number): Promise<Picked> {
	let picker: typeof import("expo-image-picker");
	let library: typeof import("expo-media-library/legacy");
	try {
		picker = await import("expo-image-picker");
		library = await import("expo-media-library/legacy");
	} catch {
		return { kind: "unavailable" };
	}

	// Full library access is what lets the app read each photo's location —
	// the step that names the neighbourhood without the agent searching for it.
	const perm = await library.requestPermissionsAsync(false).catch(() => null);
	if (!perm?.granted) return { kind: "no_permission" };

	const res = await picker.launchImageLibraryAsync({
		mediaTypes: ["images", "videos"],
		allowsMultipleSelection: true,
		selectionLimit: limit,
		orderedSelection: true,
		// HEIC becomes JPEG, and a 4K video comes down to 1080p — the film is
		// 1080 wide, and a smaller file is a faster upload on a phone network.
		preferredAssetRepresentationMode:
			picker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
		videoExportPreset: picker.VideoExportPreset.H264_1920x1080,
		quality: 0.9,
		// The file's own GPS block: the fallback when the library will not say.
		exif: true,
	});
	if (res.canceled) return { kind: "cancelled" };

	const items: { uri: string; item: NewMedia }[] = [];
	const refused: string[] = [];
	const debug = [`access=${perm.accessPrivileges ?? "?"}`];
	for (const [i, a] of res.assets.entries()) {
		const fromLibrary = await takenOf(a.assetId);
		const fromFile = takenFromExif(a.exif);
		const taken =
			fromLibrary.taken.lat !== null
				? fromLibrary.taken
				: { ...fromFile, at: fromFile.at ?? fromLibrary.taken.at };
		const line = `#${i + 1} ${a.type} ${fromLibrary.note} exifGPS=${JSON.stringify(gpsOf(a.exif))} → ${taken.lat ?? "-"},${taken.lng ?? "-"}`;
		debug.push(line);
		if (__DEV__) console.warn(`[spotlight] ${line}`);
		const s: Shaped = shape(a as PickedAsset, taken);
		if (s.ok) items.push({ uri: s.uri, item: s.item });
		else refused.push(s.reason);
	}
	return { kind: "picked", items, refused, debug };
}

/**
 * Send each file where the server said, one at a time (a phone on a cell
 * network does worse with several large uploads at once). Returns the ids
 * that arrived; `onProgress` counts files, not bytes.
 */
export async function uploadAll(
	targets: readonly UploadTarget[],
	uris: readonly string[],
	onProgress: (done: number) => void,
): Promise<string[]> {
	const fs = await import("expo-file-system/legacy");
	const arrived: string[] = [];
	for (let i = 0; i < targets.length; i++) {
		const t = targets[i];
		const uri = uris[i];
		if (!t || !uri) continue;
		try {
			const r =
				t.kind === "photo"
					? await fs.uploadAsync(t.url, uri, {
							httpMethod: "PUT",
							uploadType: fs.FileSystemUploadType.BINARY_CONTENT,
							headers: { "Content-Type": t.contentType },
						})
					: await fs.uploadAsync(t.url, uri, {
							httpMethod: "POST",
							uploadType: fs.FileSystemUploadType.MULTIPART,
							fieldName: t.field,
						});
			if (r.status >= 200 && r.status < 300) arrived.push(t.mediaId);
		} catch {
			// One failed file does not stop the rest; it is simply not counted.
		}
		onProgress(i + 1);
	}
	return arrived;
}

/**
 * The agent's photo for their card and their Spotlights (phase439): one
 * picture from the library, cropped square on the phone, sent as JPEG.
 * Null when cancelled or on a build without the picker.
 */
export async function pickPhoto(): Promise<string | null> {
	try {
		const picker = await import("expo-image-picker");
		const res = await picker.launchImageLibraryAsync({
			mediaTypes: ["images"],
			allowsEditing: true,
			aspect: [1, 1],
			quality: 0.85,
			preferredAssetRepresentationMode:
				picker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
		});
		return res.canceled ? null : (res.assets[0]?.uri ?? null);
	} catch {
		return null;
	}
}

/** PUT one JPEG to a signed upload URL. */
export async function uploadJpeg(url: string, uri: string): Promise<boolean> {
	try {
		const fs = await import("expo-file-system/legacy");
		const r = await fs.uploadAsync(url, uri, {
			httpMethod: "PUT",
			uploadType: fs.FileSystemUploadType.BINARY_CONTENT,
			headers: { "Content-Type": "image/jpeg" },
		});
		return r.status >= 200 && r.status < 300;
	} catch {
		return false;
	}
}
