/**
 * The phone's side of a message's photos and videos (phase1174): the system's
 * picker over the library, and the upload. Native modules, loaded when first
 * needed as `lib/agent/device.ts` loads them; the picker asks no permission.
 * What a chosen file is sent as is `./media.ts`, which is pure.
 */
import { MEDIA_MAX } from "@percho/shared/messages";
import { uploadImage } from "../agent/device";
import { prepareMedia } from "./api";
import {
	type PickedMedia,
	type Refusal,
	type SentMedia,
	shapeAsset,
} from "./media";

export type Picked =
	| { kind: "picked"; items: PickedMedia[]; refused: Refusal[] }
	| { kind: "cancelled" }
	/** A build from before the picker was in the app. */
	| { kind: "unavailable" };

export async function pickMedia(): Promise<Picked> {
	try {
		const picker = await import("expo-image-picker");
		const res = await picker.launchImageLibraryAsync({
			mediaTypes: ["images", "videos"],
			allowsMultipleSelection: true,
			selectionLimit: MEDIA_MAX,
			orderedSelection: true,
			// HEIC becomes JPEG, and a video comes down to 720p: what a phone's
			// screen shows, and a file a phone network sends.
			preferredAssetRepresentationMode:
				picker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
			videoExportPreset: picker.VideoExportPreset.H264_1280x720,
			quality: 0.7,
		});
		if (res.canceled) return { kind: "cancelled" };
		const shaped = res.assets.slice(0, MEDIA_MAX).map((a) => shapeAsset(a));
		return {
			kind: "picked",
			items: shaped.filter((s): s is PickedMedia => typeof s !== "string"),
			refused: shaped.filter((s): s is Refusal => typeof s === "string"),
		};
	} catch {
		// A build from before the picker, or a picker that would not open.
		return { kind: "unavailable" };
	}
}

/** Every file put up where the server said, in order. Null when one did not go. */
export async function uploadMedia(
	items: readonly PickedMedia[],
): Promise<SentMedia[] | null> {
	const slots = await prepareMedia(items.map((i) => i.mime));
	if (!slots.ok || slots.data.uploads.length !== items.length) return null;
	const sent: SentMedia[] = [];
	for (const [i, item] of items.entries()) {
		const slot = slots.data.uploads[i];
		if (!slot || !(await uploadImage(slot.url, item.uri, item.mime)))
			return null;
		sent.push({
			path: slot.path,
			kind: item.kind,
			w: item.width,
			h: item.height,
			s: item.seconds,
		});
	}
	return sent;
}
