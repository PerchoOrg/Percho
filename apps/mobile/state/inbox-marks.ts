/**
 * What the owner of this phone did to their rows of messages (phase1151):
 * which they archived, and when, and which they marked unread. Kept on the
 * phone, a user at a time — a mark is a way of keeping one's own list, and
 * nothing the other side or the server acts on (`lib/messages/marks.ts`).
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface InboxMarksState {
	/** Whose marks these are. */
	userId: string | null;
	/** mark → when it was archived. */
	archived: Record<string, string>;
	/** Marks set unread by hand. */
	unread: Record<string, true>;
	setArchived: (userId: string, mark: string, on: boolean) => void;
	setUnread: (userId: string, mark: string, on: boolean) => void;
}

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
					? { archived: get().archived, unread: get().unread }
					: { archived: {}, unread: {} };
			return {
				userId: null,
				archived: {},
				unread: {},
				setArchived: (userId, mark, on) => {
					const mine = own(userId);
					set({
						userId,
						unread: mine.unread,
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
						userId,
						archived: mine.archived,
						unread: on
							? { ...mine.unread, [mark]: true }
							: without(mine.unread, mark),
					});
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
			}),
		},
	),
);

const NONE = {};

/** This user's marks; none for anyone else. */
export function useMarks(userId: string | null): {
	archived: Readonly<Record<string, string>>;
	unread: Readonly<Record<string, true>>;
} {
	const mine = useInboxMarks((s) => userId !== null && s.userId === userId);
	const archived = useInboxMarks((s) => s.archived);
	const unread = useInboxMarks((s) => s.unread);
	return mine ? { archived, unread } : { archived: NONE, unread: NONE };
}
