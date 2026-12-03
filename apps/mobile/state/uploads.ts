/**
 * A Spotlight's photos and videos on their way up (phase651).
 *
 * The upload used to belong to the screen that started it, so the agent sat
 * on "Sending 1 of 4" for minutes (owner 2026-12-03: 「一直uploading」). It
 * belongs to the app now: New Spotlight hands the batch over and goes on to
 * the Spotlight's page, which draws how far it is.
 *
 * What has not arrived is kept on the phone (phase653), so an app that was
 * closed mid-way picks it up again: `resume` asks the server which files
 * landed anyway and for fresh targets for the rest. A file is forgotten only
 * once the server has it marked, or once it is no longer on the phone.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
	type NewMedia,
	type UploadTarget,
	markUploaded,
	resumeMedia,
} from "../lib/agent/api";
import { uploadAll } from "../lib/agent/device";
import { rehome } from "../lib/agent/upload-progress";

export type UploadJob = {
	total: number;
	done: number;
	/** Whole percent of the batch's bytes sent. */
	percent: number;
	running: boolean;
	/** Files that did not arrive, known once it has stopped; they are tried again on `resume`. */
	failed: number;
	/** Files that are no longer on the phone: only adding them again brings them back. */
	gone: number;
};

/** A file the server has a row for and may not have yet. */
type Waiting = { mediaId: string; uri: string; bytes: number };

interface UploadsState {
	/** By Spotlight id: the batch going up, or the last one that did. */
	jobs: Record<string, UploadJob>;
	/** By Spotlight id: files not known to have arrived. Kept across launches. */
	waiting: Record<string, Waiting[]>;
	start: (
		filmId: string,
		targets: readonly UploadTarget[],
		items: readonly { uri: string; item: NewMedia }[],
	) => Promise<void>;
	/** Take up what an earlier launch, or a failed batch, left of one Spotlight. */
	resume: (filmId: string) => Promise<void>;
	/** The same for every Spotlight with something left — once, when the app opens. */
	resumeAll: () => Promise<void>;
	/** Forget a finished batch, once its page has said what happened. */
	clear: (filmId: string) => void;
}

/** The file as it is on the phone now, or null when it is gone. */
async function present(uri: string): Promise<string | null> {
	const fs = await import("expo-file-system/legacy");
	const there = (u: string) =>
		fs
			.getInfoAsync(u)
			.then((i) => i.exists)
			.catch(() => false);
	if (await there(uri)) return uri;
	const moved = rehome(uri, fs.cacheDirectory);
	return moved && (await there(moved)) ? moved : null;
}

export const useUploadsStore = create<UploadsState>()(
	persist(
		(set, get) => {
			const put = (filmId: string, job: UploadJob) =>
				set((s) => ({ jobs: { ...s.jobs, [filmId]: job } }));
			const drop = (filmId: string, mediaIds: readonly string[]) =>
				set((s) => {
					const left = (s.waiting[filmId] ?? []).filter(
						(w) => !mediaIds.includes(w.mediaId),
					);
					const { [filmId]: _was, ...rest } = s.waiting;
					return {
						waiting: left.length > 0 ? { ...rest, [filmId]: left } : rest,
					};
				});

			/** Send `files` to `targets` (same order) and record each as it lands. */
			const run = async (
				filmId: string,
				targets: readonly UploadTarget[],
				files: readonly Waiting[],
				gone: number,
			) => {
				const total = files.length;
				put(filmId, {
					total,
					done: 0,
					percent: 0,
					running: true,
					failed: 0,
					gone,
				});
				const marks: Promise<void>[] = [];
				const arrived = await uploadAll(
					targets,
					files.map((f) => f.uri),
					files.map((f) => f.bytes),
					({ done, fraction }) => {
						const percent = Math.floor(fraction * 100);
						const now = get().jobs[filmId];
						// Progress arrives many times a second; the page is told per percent.
						if (now && (now.done !== done || now.percent !== percent)) {
							put(filmId, { ...now, done, percent });
						}
					},
					(mediaId) => {
						// Marked one by one, so a file that landed counts even if the
						// app is closed before the rest do. Kept waiting if the mark
						// itself fails: `resume` finds it arrived.
						marks.push(
							markUploaded(filmId, [mediaId]).then((r) => {
								if (r.ok) drop(filmId, [mediaId]);
							}),
						);
					},
				);
				await Promise.all(marks);
				put(filmId, {
					total,
					done: total,
					percent: 100,
					running: false,
					failed: total - arrived.length,
					gone,
				});
			};

			return {
				jobs: {},
				waiting: {},
				start: async (filmId, targets, items) => {
					const files = targets.flatMap((t, i) => {
						const m = items[i];
						return m
							? [{ mediaId: t.mediaId, uri: m.uri, bytes: m.item.bytes }]
							: [];
					});
					set((s) => ({
						waiting: {
							...s.waiting,
							[filmId]: [...(s.waiting[filmId] ?? []), ...files],
						},
					}));
					await run(filmId, targets, files, 0);
				},
				resume: async (filmId) => {
					if (get().jobs[filmId]?.running) return;
					const kept = get().waiting[filmId] ?? [];
					if (kept.length === 0) return;
					// Claimed at once, so a second caller does not start the same files.
					put(filmId, {
						total: kept.length,
						done: 0,
						percent: 0,
						running: true,
						failed: 0,
						gone: 0,
					});
					const here: Waiting[] = [];
					for (const w of kept) {
						const uri = await present(w.uri);
						if (uri) here.push({ ...w, uri });
					}
					const gone = kept.length - here.length;
					drop(
						filmId,
						kept
							.filter((w) => !here.some((h) => h.mediaId === w.mediaId))
							.map((w) => w.mediaId),
					);
					// Nothing to send: the page still hears what changed, if anything did.
					const quiet = (changed: boolean) => {
						if (changed) {
							put(filmId, {
								total: 0,
								done: 0,
								percent: 100,
								running: false,
								failed: 0,
								gone,
							});
						} else get().clear(filmId);
					};
					if (here.length === 0) {
						quiet(gone > 0);
						return;
					}
					const r = await resumeMedia(
						filmId,
						here.map((w) => w.mediaId),
					);
					if (!r.ok) {
						// The Spotlight is gone: nothing to send these to. Anything
						// else (offline, a server error) leaves them for next time.
						if (r.status === 404 && r.error === "not_found") {
							drop(
								filmId,
								here.map((w) => w.mediaId),
							);
						}
						quiet(gone > 0);
						return;
					}
					const targets = r.data.uploads;
					// Arrived after all, or a row the server no longer has.
					drop(
						filmId,
						here
							.filter((w) => !targets.some((t) => t.mediaId === w.mediaId))
							.map((w) => w.mediaId),
					);
					const files = targets.flatMap((t) =>
						here.filter((w) => w.mediaId === t.mediaId),
					);
					if (files.length === 0) {
						// They had arrived after all: the page has new material to show.
						quiet(true);
						return;
					}
					await run(filmId, targets, files, gone);
				},
				resumeAll: async () => {
					for (const filmId of Object.keys(get().waiting)) {
						await get().resume(filmId);
					}
				},
				clear: (filmId) =>
					set((s) => {
						const { [filmId]: _gone, ...rest } = s.jobs;
						return { jobs: rest };
					}),
			};
		},
		{
			name: "percho.uploads",
			storage: createJSONStorage(() => AsyncStorage),
			// A batch in flight does not outlive the app; what it had left does.
			partialize: (s) => ({ waiting: s.waiting }),
		},
	),
);

/** The store, once what it kept from the last launch has been read back. */
export function uploadsReady(): Promise<void> {
	if (useUploadsStore.persist.hasHydrated()) return Promise.resolve();
	return new Promise((resolve) => {
		const off = useUploadsStore.persist.onFinishHydration(() => {
			off();
			resolve();
		});
	});
}
