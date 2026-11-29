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
	const perm = await library.requestPermissionsAsync(false).catch(() => null);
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
 * The newest photos in the library, as file URIs, for the New spotlight
 * screen (phase456: its viewfinder and the library row show the agent's own
 * pictures). Only when access is ALREADY granted — opening the screen never
 * asks; without access, or on any failure, none.
 */
export async function recentPhotos(n: number): Promise<string[]> {
	try {
		const library = await import("expo-media-library/legacy");
		const perm = await library.getPermissionsAsync(false);
		if (!perm.granted) return [];
		const page = await library.getAssetsAsync({
			first: n,
			mediaType: library.MediaType.photo,
			sortBy: [[library.SortBy.creationTime, false]],
		});
		const infos = await Promise.all(
			page.assets.map((a) => library.getAssetInfoAsync(a).catch(() => null)),
		);
		return infos.flatMap((i) => (i?.localUri ? [i.localUri] : []));
	} catch {
		return [];
	}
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
 * Needs the camera's usage text and expo-location, both new in 1.1.2 (23).
 * A build without them would crash on opening the camera, so the location
 * module doubles as the test: no module → `unavailable`, and the screen says
 * to update.
 */
export async function takeMaterial(): Promise<Picked> {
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
	const items: { uri: string; item: NewMedia }[] = [];
	const refused: string[] = [];
	for (const a of res.assets) {
		// A capture can come back without its size; the file knows.
		const size =
			a.fileSize ??
			(await fs
				.getInfoAsync(a.uri)
				.then((i) => (i.exists ? i.size : 0))
				.catch(() => 0));
		const s: Shaped = shape({ ...(a as PickedAsset), fileSize: size }, taken);
		if (s.ok) items.push({ uri: s.uri, item: s.item });
		else refused.push(s.reason);
	}
	return { kind: "picked", items, refused };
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
