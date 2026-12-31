/**
 * The account's taste: read and merged at sign-in, written after changes,
 * cleared from the phone at sign-out (phase464.1). `lib/supabase` is an
 * in-memory `buyer_tastes`; everything else is the real stores.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react-native", () => ({
	AppState: { addEventListener: () => ({ remove: () => {} }) },
}));

const rows = new Map<string, unknown>();
const upserts: Array<{ user_id: string; state: unknown }> = [];
vi.mock("../lib/supabase", () => ({
	supabase: () => ({
		from: () => ({
			select: () => ({
				eq: (_col: string, uid: string) => ({
					maybeSingle: async () => ({
						data: rows.has(uid) ? { state: rows.get(uid) } : null,
						error: null,
					}),
				}),
			}),
			upsert: async (row: { user_id: string; state: unknown }) => {
				upserts.push(row);
				rows.set(row.user_id, JSON.parse(JSON.stringify(row.state)));
				return { error: null };
			},
		}),
	}),
}));

import { defaultWeights } from "@percho/shared/priorities";
import { EMPTY_SIGNALS } from "../lib/feed/signals";
import { useAuthStore } from "./auth";
import { useFeedSession } from "./feed-session";
import { usePriorityStore } from "./priorities";
import { localTaste, reconcileTaste } from "./taste-sync";

const likes = (id: string) => ({ ...EMPTY_SIGNALS, likedCommunityIds: [id] });
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(async () => {
	rows.clear();
	upserts.length = 0;
	useAuthStore.setState({ session: null, hydrated: true });
	await flush();
	useFeedSession.setState({
		signals: EMPTY_SIGNALS,
		recent: [],
		seenIds: [],
		hydrated: true,
	});
	usePriorityStore.setState({ weights: defaultWeights(), hydrated: true });
});

describe("taste sync", () => {
	it("a new phone takes the account's taste whole", async () => {
		rows.set("u1", {
			v: 1,
			signals: { ...EMPTY_SIGNALS, likedCommunityIds: ["windward"] },
			recent: [],
			priorities: { ...defaultWeights(), schools: 3 },
		});
		await reconcileTaste("u1");
		expect(useFeedSession.getState().signals.likedCommunityIds).toEqual([
			"windward",
		]);
		expect(usePriorityStore.getState().weights.schools).toBe(3);
	});

	it("a used phone and an account become one, and it goes back up", async () => {
		useFeedSession.setState({
			signals: { ...EMPTY_SIGNALS, likedCommunityIds: ["local"] },
		});
		rows.set("u1", {
			v: 1,
			signals: { ...EMPTY_SIGNALS, likedCommunityIds: ["server"] },
			recent: [],
			priorities: defaultWeights(),
		});
		await reconcileTaste("u1");
		expect(
			[...useFeedSession.getState().signals.likedCommunityIds].sort(),
		).toEqual(["local", "server"]);
		expect(upserts.at(-1)?.user_id).toBe("u1");
	});

	it("an account with no row gets this phone's taste", async () => {
		useFeedSession.setState({ signals: likes("h") });
		await reconcileTaste("u2");
		expect(rows.get("u2")).toMatchObject({
			v: 1,
			signals: likes("h"),
			downsVoid: true,
		});
	});

	it("writes nothing for a phone and an account that know nothing", async () => {
		await reconcileTaste("u3");
		expect(upserts).toHaveLength(0);
	});

	it("a change after sign-in goes up after a pause", async () => {
		vi.useFakeTimers();
		try {
			await reconcileTaste("u4");
			useFeedSession.setState({ signals: likes("later") });
			expect(upserts).toHaveLength(0);
			await vi.advanceTimersByTimeAsync(4100);
			expect(upserts.at(-1)?.state).toMatchObject({
				signals: likes("later"),
			});
		} finally {
			vi.useRealTimers();
		}
	});

	it("sign-out takes the taste off the phone", async () => {
		useAuthStore.setState({
			session: { user: { id: "u5" } } as never,
			hydrated: true,
		});
		await flush();
		await flush();
		useFeedSession.setState({ signals: likes("mine") });
		usePriorityStore.setState({ weights: { ...defaultWeights(), cost: 3 } });
		useAuthStore.setState({ session: null, hydrated: true });
		await flush();
		expect(localTaste().signals).toEqual(EMPTY_SIGNALS);
		expect(localTaste().priorities).toEqual(defaultWeights());
	});
});
