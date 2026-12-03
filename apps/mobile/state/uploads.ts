/**
 * A Spotlight's photos and videos on their way up (phase651).
 *
 * The upload used to belong to the screen that started it, so the agent sat
 * on "Sending 1 of 4" for minutes (owner 2026-12-03: 「一直uploading」). It
 * belongs to the app now: New Spotlight hands the batch over and goes on to
 * the Spotlight's page, which draws how far it is. Not kept across launches —
 * an app that is closed mid-way has lost what had not arrived.
 */
import { create } from "zustand";
import {
	type NewMedia,
	type UploadTarget,
	markUploaded,
} from "../lib/agent/api";
import { uploadAll } from "../lib/agent/device";

export type UploadJob = {
	total: number;
	done: number;
	/** Whole percent of the batch's bytes sent. */
	percent: number;
	running: boolean;
	/** Files that did not arrive, known once it has stopped. */
	failed: number;
};

interface UploadsState {
	/** By Spotlight id: the batch going up, or the last one that did. */
	jobs: Record<string, UploadJob>;
	start: (
		filmId: string,
		targets: readonly UploadTarget[],
		items: readonly { uri: string; item: NewMedia }[],
	) => Promise<void>;
	/** Forget a finished batch, once its page has said what happened. */
	clear: (filmId: string) => void;
}

export const useUploadsStore = create<UploadsState>()((set, get) => {
	const put = (filmId: string, job: UploadJob) =>
		set((s) => ({ jobs: { ...s.jobs, [filmId]: job } }));
	return {
		jobs: {},
		start: async (filmId, targets, items) => {
			const total = items.length;
			put(filmId, { total, done: 0, percent: 0, running: true, failed: 0 });
			const arrived = await uploadAll(
				targets,
				items.map((m) => m.uri),
				items.map((m) => m.item.bytes),
				({ done, fraction }) => {
					const percent = Math.floor(fraction * 100);
					const now = get().jobs[filmId];
					// Progress arrives many times a second; the page is told per percent.
					if (now && (now.done !== done || now.percent !== percent)) {
						put(filmId, { ...now, done, percent });
					}
				},
			);
			if (arrived.length > 0) await markUploaded(filmId, arrived);
			put(filmId, {
				total,
				done: total,
				percent: 100,
				running: false,
				failed: total - arrived.length,
			});
		},
		clear: (filmId) =>
			set((s) => {
				const { [filmId]: _gone, ...rest } = s.jobs;
				return { jobs: rest };
			}),
	};
});
