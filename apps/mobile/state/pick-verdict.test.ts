/**
 * An answer on an agent's list, taken into the app (phase1586). The saved store
 * is a stand-in, as in `verdict.test.ts`.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const saved = vi.hoisted(() => ({ ids: new Set<string>() }));
vi.mock("./saved", () => ({
	savedSynced: () => Promise.resolve(),
	useSavedStore: {
		getState: () => ({
			isSaved: (id: string) => saved.ids.has(id),
			toggle: (id: string) => {
				if (saved.ids.has(id)) saved.ids.delete(id);
				else saved.ids.add(id);
				return saved.ids.has(id);
			},
		}),
	},
}));

import { EMPTY_SIGNALS } from "../lib/feed/signals";
import type { BuyerPickPlace, BuyerVerdict } from "../lib/you/agent-picks";
import { useFeedSession } from "./feed-session";
import { takeAnswer, usePicksTaken } from "./pick-verdict";
import { clearLike, toggleLike } from "./verdict";

const pick = (kind: "community" | "city" = "community"): BuyerPickPlace => ({
	kind,
	id: kind === "city" ? "uuid-of-suwanee" : "c1",
	slug: kind === "city" ? "suwanee-ga" : "windward",
	name: kind === "city" ? "Suwanee" : "Windward",
	place: "GA",
	cover: "",
	price: null,
	facts: [],
	homesAll: 0,
	reason: null,
	film: null,
	homesInBudget: [],
	reaction: { verdict: null, note: null },
});
const answer = (
	v: BuyerVerdict | null,
	kind?: "community" | "city",
	user = "u1",
) => takeAnswer(user, "code", pick(kind), v);
const session = () => useFeedSession.getState();
const windward = {
	id: "c1",
	kind: "community" as const,
	title: "Windward",
	subtitle: "GA",
};

beforeEach(() => {
	saved.ids.clear();
	usePicksTaken.setState({ userId: null, taken: {} });
	useFeedSession.setState({ signals: EMPTY_SIGNALS, seenIds: [], recent: [] });
});

describe("takeAnswer", () => {
	it("a like is the app's heart, and taken back it goes", async () => {
		await answer("like");
		expect([...saved.ids]).toEqual(["c1"]);
		expect(session().signals.likedCommunityIds).toEqual(["c1"]);
		await answer("pass");
		expect(saved.ids.size).toBe(0);
		expect(session().signals.likedCommunityIds).toEqual([]);
	});

	it("a pass or a maybe changes nothing in the app", async () => {
		const before = session();
		await answer("pass");
		await answer("maybe");
		await answer(null);
		expect(session()).toEqual(before);
	});

	it("a pass leaves a heart given in the app", async () => {
		toggleLike(windward);
		await answer("pass");
		expect([...saved.ids]).toEqual(["c1"]);
	});

	it("is not news under the list's other code, once its heart was taken away", async () => {
		await takeAnswer("u1", "link", pick(), "like", true);
		clearLike("c1", "community");
		await takeAnswer("u1", "own", pick(), "like", true);
		expect(saved.ids.size).toBe(0);
		// Given there, it is.
		await takeAnswer("u1", "own", pick(), null);
		await takeAnswer("u1", "own", pick(), "like");
		expect([...saved.ids]).toEqual(["c1"]);
	});

	it("is taken once: a heart taken away since stays away", async () => {
		await answer("like");
		clearLike("c1", "community");
		await answer("like");
		expect(saved.ids.size).toBe(0);
	});

	it("remembers for one account at a time", async () => {
		await answer("like");
		clearLike("c1", "community");
		await answer("like", "community", "u2");
		expect([...saved.ids]).toEqual(["c1"]);
	});
});

describe("a city", () => {
	it("is saved as its card is, not by the list's id", async () => {
		await answer("like", "city");
		expect([...saved.ids]).toEqual(["area-city:suwanee-ga"]);
		expect(session().signals.likedAreaIds).toEqual(["city:suwanee-ga"]);
		expect(session().recent[0]).toMatchObject({
			id: "area-city:suwanee-ga",
			kind: "area",
			geoUnitId: "city:suwanee-ga",
		});
	});

	it("kept under the list's id by an earlier build, moves", async () => {
		toggleLike({ ...windward, id: "uuid-of-suwanee", kind: "area" });
		await answer("like", "city");
		expect([...saved.ids]).toEqual(["area-city:suwanee-ga"]);
		expect(session().recent.map((e) => e.id)).toEqual(["area-city:suwanee-ga"]);
	});
});
