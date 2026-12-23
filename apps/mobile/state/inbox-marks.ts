/**
 * What the owner of this phone did to their rows of messages (phase1151):
 * which they archived, and when, and which they marked unread. Kept on the
 * phone, a user at a time — a mark is a way of keeping one's own list, and
 * nothing the other side or the server acts on (`lib/messages/marks.ts`).
 *
 * And which new homes to send an agent has looked at (phase1168): the count
 * on the Agent tab is of the others.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMemo } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface InboxMarksState {
	/** Whose marks these are. */
	userId: string | null;
	/** mark → when it was archived. */
	archived: Record<string, string>;
	/** Marks set unread by hand. */
	unread: Record<string, true>;
	/** mark → when the row was deleted from this phone's lists (phase1154). */
	deleted: Record<string, string>;
	/** The new homes to send there were when the Agent tab was last shown. */
	seenHomes: readonly string[];
	setArchived: (userId: string, mark: string, on: boolean) => void;
	setDeleted: (userId: string, mark: string) => void;
	setUnread: (userId: string, mark: string, on: boolean) => void;
	/** All there are now: one sent, passed over or sold needs no remembering. */
	setSeenHomes: (userId: string, ids: readonly string[]) => void;
}

const NO_HOMES: readonly string[] = [];

const without = <V>(all: Record<string, V>, key: string): Record<string, V> => {
	const { [key]: _gone, ...rest } = all;
	return rest;
};

export const useInboxMarks = create<InboxMarksState>()(
	persist(
		(set, get) => {
			/** Another account's marks are never this one's. */
			const own = (userId: string) =>
				get().userId === userId
					? {
							archived: get().archived,
							unread: get().unread,
							deleted: get().deleted,
							seenHomes: get().seenHomes,
						}
					: { archived: {}, unread: {}, deleted: {}, seenHomes: NO_HOMES };
			return {
				userId: null,
				archived: {},
				unread: {},
				deleted: {},
				seenHomes: NO_HOMES,
				setDeleted: (userId, mark) => {
					const mine = own(userId);
					set({
						...mine,
						userId,
						archived: without(mine.archived, mark),
						unread: without(mine.unread, mark),
						deleted: { ...mine.deleted, [mark]: new Date().toISOString() },
					});
				},
				setArchived: (userId, mark, on) => {
					const mine = own(userId);
					set({
						...mine,
						userId,
						archived: on
							? { ...mine.archived, [mark]: new Date().toISOString() }
							: without(mine.archived, mark),
					});
				},
				setUnread: (userId, mark, on) => {
					const mine = own(userId);
					if (on === (mine.unread[mark] === true) && get().userId === userId)
						return;
					set({
						...mine,
						userId,
						unread: on
							? { ...mine.unread, [mark]: true }
							: without(mine.unread, mark),
					});
				},
				setSeenHomes: (userId, ids) => {
					const mine = own(userId);
					if (
						ids.length === mine.seenHomes.length &&
						ids.every((id, i) => id === mine.seenHomes[i])
					)
						return;
					set({ ...mine, userId, seenHomes: ids });
				},
			};
		},
		{
			name: "percho-v3:inbox-marks:v1",
			storage: createJSONStorage(() => AsyncStorage),
			partialize: (s) => ({
				userId: s.userId,
				archived: s.archived,
				unread: s.unread,
				deleted: s.deleted,
				seenHomes: s.seenHomes,
			}),
		},
	),
);

const NONE = {};

/** This user's marks; none for anyone else. The same object until one changes. */
export function useMarks(userId: string | null): {
	archived: Readonly<Record<string, string>>;
	unread: Readonly<Record<string, true>>;
	deleted: Readonly<Record<string, string>>;
	seenHomes: readonly string[];
} {
	const mine = useInboxMarks((s) => userId !== null && s.userId === userId);
	const archived = useInboxMarks((s) => s.archived);
	const unread = useInboxMarks((s) => s.unread);
	const deleted = useInboxMarks((s) => s.deleted);
	const seenHomes = useInboxMarks((s) => s.seenHomes);
	return useMemo(
		() =>
			mine
				? { archived, unread, deleted, seenHomes }
				: { archived: NONE, unread: NONE, deleted: NONE, seenHomes: NO_HOMES },
		[mine, archived, unread, deleted, seenHomes],
	);
}
