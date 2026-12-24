/**
 * How much of a film an Android player may hold (phase1222).
 *
 * Android's player keeps what it has downloaded on the app's Java heap, which
 * has a ceiling (192 MB on the emulator, 256 MB on many phones), and the feed
 * has several players alive at once: the film on show and the ones waiting
 * beside it. Left to itself each holds 20 seconds or more. On the first walk
 * the heap stood at about 100 MB on the first film and 143 MB four films on,
 * and the app stopped on `OutOfMemoryError` at the next large download.
 *
 * So a waiting film holds only enough to start at once, and the film on show
 * a few seconds more. iOS keeps its buffer elsewhere and decides for itself;
 * the caller does not ask there.
 */
import type { BufferOptions } from "expo-video";

const MB = 1024 * 1024;

export function androidFilmBuffer(isTop: boolean): BufferOptions {
	return isTop
		? { preferredForwardBufferDuration: 10, maxBufferBytes: 12 * MB }
		: { preferredForwardBufferDuration: 3, maxBufferBytes: 3 * MB };
}
