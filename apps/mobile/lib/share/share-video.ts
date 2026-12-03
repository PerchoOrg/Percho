/**
 * A film shared as a video file (phase592) — for Instagram and Rednote,
 * whose composers take a video from the phone and nowhere to put a link
 * (Vivian, 2026-12-03: 「没有真正的视频可以上传」).
 *
 * The server has Cloudflare make the film's MP4 (asked again until it is
 * ready), the file comes down to the cache, and the iOS share sheet is handed
 * the file. Only for an agent the server allows (`AgentCard.canShareVideo`).
 */
import { Alert, Share } from "react-native";
import { useShareVideo } from "../../state/share-video";
import { prepareShareVideo } from "../agent/api";

export type VideoTarget = { kind: "community" | "city"; slug: string };

/** How often, and how long, the app asks for a file still being made. */
const ASK_EVERY_MS = 2000;
const ASK_TIMES = 60;

/**
 * "Save Video" writes to the photo library, and this build declares no
 * permission to (`savePhotosPermission: false`) — iOS ends an app that tries.
 */
const NOT_OFFERED = ["com.apple.UIKit.activity.SaveToCameraRoll"];

export const preparingLabel = (percent: number) =>
	percent > 0 ? `Preparing video… ${percent}%` : "Preparing video…";

export const downloadingLabel = (written: number, expected: number) =>
	expected > 0
		? `Downloading… ${Math.min(100, Math.round((written / expected) * 100))}%`
		: "Downloading…";

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function fileUrl(target: VideoTarget): Promise<string | null> {
	const { setLabel } = useShareVideo.getState();
	for (let i = 0; i < ASK_TIMES; i++) {
		const r = await prepareShareVideo(target);
		if (!r.ok) return null;
		if (r.data.url) return r.data.url;
		setLabel(preparingLabel(r.data.percent));
		await wait(ASK_EVERY_MS);
	}
	return null;
}

export async function shareVideo(
	target: VideoTarget,
	/** The agent sent it somewhere — not called when they close the sheet. */
	onShared?: () => void,
): Promise<void> {
	const { label, setLabel } = useShareVideo.getState();
	// A second tap while one is on its way.
	if (label) return;
	setLabel(preparingLabel(0));
	let uri: string | null = null;
	try {
		const url = await fileUrl(target);
		if (url) {
			const fs = await import("expo-file-system/legacy");
			const got = await fs
				.createDownloadResumable(
					url,
					`${fs.cacheDirectory}percho-${target.slug}.mp4`,
					{},
					(p) =>
						setLabel(
							downloadingLabel(
								p.totalBytesWritten,
								p.totalBytesExpectedToWrite,
							),
						),
				)
				.downloadAsync();
			if (got && got.status === 200) uri = got.uri;
		}
	} catch {
		// Falls through to the alert.
	}
	setLabel(null);
	if (!uri) {
		// Usually the file is still being made, not a lost connection: the
		// request stands, and the next tap finds it ready (phase639).
		Alert.alert(
			"The video isn't ready yet",
			"It is still being made. Try again in a minute.",
		);
		return;
	}
	const result = await Share.share(
		{ url: uri },
		{ excludedActivityTypes: NOT_OFFERED },
	).catch(() => null);
	if (result?.action === Share.sharedAction) onShared?.();
}
