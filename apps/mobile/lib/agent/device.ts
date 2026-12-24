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
	shape,
	takenFromExif,
	takenFromInfo,
} from "./material";
import { UPLOADS_AT_ONCE, overall, pool } from "./upload-progress";

export type Picked =
	| {
			kind: "picked";
			items: { uri: string; item: NewMedia }[];
			refused: string[];
	  }
	| { kind: "cancelled" }
	| { kind: "unavailable" };

const NOWHERE: Taken = { lat: null, lng: null, at: null };

/**
 * Where and when the library says an asset was taken. Needs photo-library
 * access; without it — or for a file that came from another app and carries
 * no location — the item is simply unlocated.
 */
async function takenOf(assetId: string | null | undefined): Promise<Taken> {
	if (!assetId) return NOWHERE;
	try {
		const library = await import("expo-media-library/legacy");
		// Resolves null for an asset the app may not see (limited access).
		const info = await library.getAssetInfoAsync(assetId);
		return info ? takenFromInfo(info) : NOWHERE;
	} catch {
		return NOWHERE;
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
	// Refusing it no longer stops anything (phase447): the picker itself needs
	// no permission, so the photos still come, located only by their own GPS,
	// and the agent names the place.
	// Photos and videos only: asked plainly, Android would open with "music and
	// audio", which nothing here reads (the list is Android's; iOS has no such split).
	const perm = await library
		.requestPermissionsAsync(false, ["photo", "video"])
		.catch(() => null);
	const canRead = perm?.granted === true;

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
	for (const a of res.assets) {
		const fromLibrary = canRead ? await takenOf(a.assetId) : NOWHERE;
		const fromFile = takenFromExif(a.exif);
		const taken =
			fromLibrary.lat !== null
				? fromLibrary
				: { ...fromFile, at: fromFile.at ?? fromLibrary.at };
		const s: Shaped = shape(a as PickedAsset, taken);
		if (s.ok) items.push({ uri: s.uri, item: s.item });
		else refused.push(s.reason);
	}
	return { kind: "picked", items, refused };
}

/**
 * One photo or video from the camera, placed where the phone is (phase454;
 * owner 2026-11-29: 「new spotlight默认是选择已有的？要支持拍摄」).
 *
 * The camera writes no GPS into what it hands back, so the phone's own
 * position stands in — asked for while the camera is open, so it is ready
 * when the shot is. Location refused or unknown: the item is unlocated and
 * the Where step asks for the name, as for any unlocated photo.
 *
 * From 1.1.4 (30) on (phase653; owner 2026-12-03: 「拍的照片和视频也要在本地
 * 存着」) every shot is also saved to the phone's library, and a video is
 * re-encoded to 1080p HEVC before it is sized and sent — the camera hands it
 * over as recorded, several times larger. `onPreparing` is called when that
 * re-encoding starts: it takes a few seconds and the screen should say so.
 * Both hang on the app's own native module, which older builds do not have:
 * they also lack the "add to your library" usage text, and asking for that
 * permission without it would close the app.
 *
 * Needs the camera's usage text and expo-location, both new in 1.1.2 (23).
 * A build without them would crash on opening the camera, so the location
 * module doubles as the test: no module → `unavailable`, and the screen says
 * to update.
 */
export async function takeMaterial(onPreparing?: () => void): Promise<Picked> {
	let picker: typeof import("expo-image-picker");
	let location: typeof import("expo-location");
	try {
		picker = await import("expo-image-picker");
		location = await import("expo-location");
		await location.getForegroundPermissionsAsync();
	} catch {
		return { kind: "unavailable" };
	}

	const cam = await picker.requestCameraPermissionsAsync().catch(() => null);
	if (!cam?.granted) return { kind: "cancelled" };

	const here = location
		.requestForegroundPermissionsAsync()
		.then((p) =>
			p.granted
				? location.getCurrentPositionAsync({
						accuracy: location.Accuracy.Balanced,
					})
				: null,
		)
		.catch(() => null);

	const res = await picker.launchCameraAsync({
		mediaTypes: ["images", "videos"],
		videoMaxDuration: 300,
		quality: 0.9,
	});
	if (res.canceled) return { kind: "cancelled" };

	const pos = await here;
	const taken: Taken = {
		lat: pos?.coords.latitude ?? null,
		lng: pos?.coords.longitude ?? null,
		at: new Date().toISOString(),
	};
	const fs = await import("expo-file-system/legacy");
	const sizeOf = (uri: string) =>
		fs
			.getInfoAsync(uri)
			.then((i) => (i.exists ? i.size : 0))
			.catch(() => 0);
	const { hasVideoShrink, shrinkVideo } = await import("./video-shrink");
	if (hasVideoShrink) await keepInLibrary(res.assets.map((a) => a.uri));

	const items: { uri: string; item: NewMedia }[] = [];
	const refused: string[] = [];
	for (const a of res.assets) {
		// A capture can come back without its size; the file knows.
		let uri = a.uri;
		let size = a.fileSize ?? (await sizeOf(uri));
		if (a.type === "video" && hasVideoShrink) {
			onPreparing?.();
			const small = await shrinkVideo(uri);
			const smallSize = small ? await sizeOf(small) : 0;
			// A phone already recording in HEVC can come out no smaller.
			if (small && smallSize > 0 && smallSize < size) {
				uri = small;
				size = smallSize;
			}
		}
		const s: Shaped = shape(
			{ ...(a as PickedAsset), uri, fileSize: size },
			taken,
		);
		if (s.ok) items.push({ uri: s.uri, item: s.item });
		else refused.push(s.reason);
	}
	return { kind: "picked", items, refused };
}

/**
 * A copy of each shot in the phone's own library. Never in the way: refused
 * access or a failed save leaves the shot in the app exactly as before.
 */
async function keepInLibrary(uris: readonly string[]): Promise<void> {
	try {
		const library = await import("expo-media-library/legacy");
		// Add-only access is enough, and is all that is asked for here.
		const perm = await library.requestPermissionsAsync(true, [
			"photo",
			"video",
		]);
		if (!perm.granted) return;
		for (const uri of uris) {
			await library.saveToLibraryAsync(uri).catch(() => undefined);
		}
	} catch {
		// No module on this build.
	}
}

/** Where a batch of uploads is: files finished, and the share of all bytes sent (0–1). */
export type UploadProgress = { done: number; fraction: number };

/**
 * Send each file where the server said, two at a time (phase651; one at a
 * time before, and a long video held every photo behind it). Returns the ids
 * that arrived. `sizes` are the files' bytes, so `onProgress` can say how
 * much of the whole batch has gone, not only how many files.
 *
 * The transfers are iOS background ones (the module's default): they carry
 * on while the app is out of sight, and the rest start when it is back.
 */
export async function uploadAll(
	targets: readonly UploadTarget[],
	uris: readonly string[],
	sizes: readonly number[],
	onProgress: (p: UploadProgress) => void,
	/** Told of each file as it lands, so it can be recorded before the batch ends. */
	onArrived?: (mediaId: string) => void,
): Promise<string[]> {
	const fs = await import("expo-file-system/legacy");
	const arrived: string[] = [];
	const sent = targets.map(() => 0);
	let done = 0;
	const tell = () => onProgress({ done, fraction: overall(sizes, sent) });
	await pool(targets.length, UPLOADS_AT_ONCE, async (i) => {
		const t = targets[i];
		const uri = uris[i];
		if (t && uri) {
			try {
				const r = await fs
					.createUploadTask(
						t.url,
						uri,
						t.kind === "photo"
							? {
									httpMethod: "PUT",
									uploadType: fs.FileSystemUploadType.BINARY_CONTENT,
									headers: { "Content-Type": t.contentType },
								}
							: {
									httpMethod: "POST",
									uploadType: fs.FileSystemUploadType.MULTIPART,
									fieldName: t.field,
								},
						(p) => {
							sent[i] = p.totalBytesSent;
							tell();
						},
					)
					.uploadAsync();
				if (r && r.status >= 200 && r.status < 300) {
					arrived.push(t.mediaId);
					onArrived?.(t.mediaId);
				}
			} catch {
				// One failed file does not stop the rest; it is simply not counted.
			}
		}
		// Arrived or not, this file is no longer what the batch is waiting for.
		sent[i] = sizes[i] ?? 0;
		done++;
		tell();
	});
	return arrived;
}

/**
 * The agent's photo for their card and their Spotlights (phase439): one
 * picture from the library, sent as JPEG. Null when cancelled or on a build
 * without the picker.
 *
 * No crop step (phase672; owner: 「点击换头像卡顿很久才出选择照片的界面」):
 * on iOS `allowsEditing` makes expo-image-picker present the old
 * UIImagePickerController, which reads the whole library before it shows;
 * without it the system photo picker opens at once. The photo is drawn in a
 * circle with `cover`, so the middle of the picture is what shows.
 *
 * Uncropped, the whole picture is sent, and the `avatars` bucket takes 5 MB
 * a file: it comes at JPEG quality 0.6, and one still over the limit is
 * answered "too_large" rather than failing at the upload.
 */
export async function pickPhoto(): Promise<string | "too_large" | null> {
	try {
		const picker = await import("expo-image-picker");
		const res = await picker.launchImageLibraryAsync({
			mediaTypes: ["images"],
			quality: 0.6,
			preferredAssetRepresentationMode:
				picker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
		});
		const asset = res.canceled ? undefined : res.assets[0];
		if (!asset) return null;
		if ((asset.fileSize ?? 0) > AVATAR_MAX_BYTES) return "too_large";
		return asset.uri;
	} catch {
		return null;
	}
}

/** The `avatars` bucket's own limit, less a margin. */
const AVATAR_MAX_BYTES = 4.8 * 1024 * 1024;

/** PUT one JPEG to a signed upload URL. */
export async function uploadJpeg(url: string, uri: string): Promise<boolean> {
	return uploadImage(url, uri, "image/jpeg");
}

/** PUT one picture of the given type to a signed upload URL. */
export async function uploadImage(
	url: string,
	uri: string,
	contentType: string,
): Promise<boolean> {
	try {
		const fs = await import("expo-file-system/legacy");
		const r = await fs.uploadAsync(url, uri, {
			httpMethod: "PUT",
			uploadType: fs.FileSystemUploadType.BINARY_CONTENT,
			headers: { "Content-Type": contentType },
		});
		return r.status >= 200 && r.status < 300;
	} catch {
		return false;
	}
}

/**
 * Screenshots for a feedback message (phase665): up to `limit` pictures from
 * the library. A screenshot is a PNG and stays one; anything else comes as
 * JPEG (HEIC is converted). Empty when cancelled or on a build without the
 * picker.
 */
export async function pickScreenshots(
	limit: number,
): Promise<{ uri: string; mime: "image/png" | "image/jpeg" }[]> {
	try {
		const picker = await import("expo-image-picker");
		const res = await picker.launchImageLibraryAsync({
			mediaTypes: ["images"],
			allowsMultipleSelection: true,
			selectionLimit: limit,
			quality: 0.8,
			preferredAssetRepresentationMode:
				picker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
		});
		if (res.canceled) return [];
		return res.assets.slice(0, limit).map((a) => ({
			uri: a.uri,
			mime: a.mimeType === "image/png" ? "image/png" : "image/jpeg",
		}));
	} catch {
		return [];
	}
}
