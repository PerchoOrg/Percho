/**
 * The app's own native module, `modules/video-shrink` (phase653): a 1080p
 * HEVC copy of a video shot in the app, for uploading. It is in builds from
 * 1.1.4 (30) on; on an older build `native` is null — which is also how the
 * app knows it is running on a build that carries the "add to your library"
 * usage text.
 *
 * This file is outside the module's folder on purpose: an update for an older
 * build is published from a checkout with that folder removed, so its
 * fingerprint is the older build's, and the JS must still be there.
 */
import { requireOptionalNativeModule } from "expo";

const native = requireOptionalNativeModule<{
	shrinkAsync(uri: string): Promise<string>;
}>("VideoShrink");

/** True on a build that has this module (1.1.4 (30) and later). */
export const hasVideoShrink = native !== null;

/** The smaller copy's uri, or null when there is no module or it failed. */
export async function shrinkVideo(uri: string): Promise<string | null> {
	if (!native) return null;
	try {
		return await native.shrinkAsync(uri);
	} catch {
		return null;
	}
}
