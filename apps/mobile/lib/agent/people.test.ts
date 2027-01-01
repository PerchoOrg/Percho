import { placeSaid } from "@percho/shared/picks";
import { describe, expect, it } from "vitest";
import type { PickDetail, PickListItem, PickPerson } from "./api";
import { ownLists, peopleOf, peopleSummary, saidBy, totals } from "./people";

const person = (patch: Partial<PickPerson>): PickPerson => ({
	id: "x",
	name: "Lily Chen",
	url: "",
	inApp: false,
	selfMade: false,
	draft: false,
	openedAt: "2026-12-31T00:00:00Z",
	answeredAt: null,
	answers: [],
	...patch,
});
const place = (id: string, name: string, reaction = null) => ({
	id,
	name,
	reaction,
});
const pick = (patch: object) =>
	({
		id: "link",
		clientName: "Lily and Daniel",
		shared: true,
		openedAt: null,
		places: [place("a", "Ashbury"), place("b", "Art Foundry")],
		persons: [],
		...patch,
	}) as unknown as PickDetail;

describe("the people of a list", () => {
	it("are a link's, each with their own answers", () => {
		const people = peopleOf(
			pick({
				persons: [
					person({
						id: "l",
						answers: [
							{ placeId: "a", answer: "like", passReason: null, note: null },
						],
					}),
					person({
						id: "d",
						name: "Daniel",
						answers: [
							{
								placeId: "a",
								answer: "pass",
								passReason: "Too far",
								note: null,
							},
							{ placeId: "b", answer: null, passReason: null, note: "HOA?" },
						],
					}),
				],
			}),
		);
		expect(people.map((p) => p.label)).toEqual(["Lily", "Daniel"]);
		expect(people.map((p) => p.answers.a?.answer)).toEqual(["like", "pass"]);
		expect(people[0]?.answers.b).toBeUndefined();
	});

	it("are the client first, then whoever else opened their link", () => {
		const people = peopleOf(
			pick({
				id: "lily",
				clientName: "Lily Chen",
				shared: false,
				places: [
					{
						id: "a",
						name: "Ashbury",
						reaction: {
							verdict: null,
							answer: "maybe",
							note: "Pool?",
							watchedAt: null,
							openedHomes: [],
						},
					},
				],
				persons: [person({ id: "m", name: null, selfMade: true })],
			}),
		);
		expect(people.map((p) => [p.id, p.label, p.opens])).toEqual([
			["lily", "Lily", true],
			["m", "Someone", false],
		]);
		expect(people[0]?.answers.a?.answer).toBe("maybe");
	});

	it("are put together place by place, each under their name", () => {
		const said = (
			placeId: string,
			answer: "like" | "maybe" | "pass" | null,
			note: string | null = null,
			passReason: string | null = null,
		) => ({ placeId, answer, passReason, note });
		const people = peopleOf(
			pick({
				persons: [
					person({ id: "1", answers: [said("a", "like", "Pool?")] }),
					person({ id: "2", name: null, answers: [said("a", "like")] }),
					person({
						id: "3",
						name: "Tom",
						// The last is a place taken off the list since.
						answers: [
							said("a", "pass", null, "Too far"),
							said("b", null, "HOA?"),
							said("z", "like"),
						],
					}),
				],
			}),
		);
		expect(placeSaid(saidBy(people), "a")).toEqual({
			like: { count: 2, names: ["Lily"] },
			maybe: { count: 0, names: [] },
			pass: { count: 1, names: ["Tom"] },
			notes: [
				{ name: "Lily", reason: null, note: "Pool?" },
				{ name: "Tom", reason: "Too far", note: null },
			],
		});
		expect(placeSaid(saidBy(people), "c")).toBeNull();
		expect(totals(people, ["a", "b"])).toEqual({
			liked: 2,
			maybe: 0,
			notes: 2,
		});
	});
});

describe("a link for several in the agent's lists", () => {
	const now = Date.parse("2026-12-31T12:00:00Z");
	const link = (all: number, opened: number, sent: number, draft = false) =>
		({
			closed: false,
			draft,
			createdAt: "2026-12-30T12:00:00Z",
			people: { all, opened, sent },
		}) as unknown as PickListItem;

	it("says how far its people are", () => {
		expect(peopleSummary(link(3, 0, 0, true), now)).toBe(
			"Made yesterday · not sent yet",
		);
		expect(peopleSummary(link(3, 0, 0), now)).toBe(
			"Sent yesterday · not opened yet",
		);
		expect(peopleSummary(link(3, 2, 0), now)).toBe("2 of 3 opened it");
		expect(peopleSummary(link(3, 3, 2), now)).toBe("2 of 3 sent a shortlist");
	});

	it("is there once: its people's lists are on its page", () => {
		const row = (id: string, fromId: string | null) =>
			({ id, fromId }) as unknown as PickListItem;
		expect(
			ownLists([row("link", null), row("lily", "link")]).map((p) => p.id),
		).toEqual(["link"]);
	});
});
