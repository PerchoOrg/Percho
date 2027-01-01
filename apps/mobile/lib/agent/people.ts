/**
 * The people of one list (phase1636): those a link for several was made for and
 * those who opened it, or a client and whoever else opened their link. Each
 * with their own answers, which the list's page puts together place by place
 * (owner, 2026-12-31: 「看到谁谁谁点赞…以及谁谁谁说了什么话 这样比单独对每个人去维护这么
 * 一个清单更有意义」). Pure.
 */
import {
	type PersonSaid,
	greetingName,
	placesWords,
} from "@percho/shared/picks";
import type { PickDetail, PickListItem, PickPerson } from "./api";
import { ago } from "./picks";

type Answer = Omit<PickPerson["answers"][number], "placeId">;

/** What somebody is called until they say their name. */
const SOMEONE = "Someone";

export type Person = {
	/** Their own list, which opens their page. */
	id: string;
	/** "Lily"; "Someone" until they say. */
	label: string;
	answers: Record<string, Answer>;
	openedAt: string | null;
	/** When they sent their shortlist. */
	answeredAt: string | null;
	/** Somebody with a page: they have a name, or an account. */
	opens: boolean;
};

/** A client first on their own list; on a link, its people as the server has them. */
export function peopleOf(
	pick: Pick<
		PickDetail,
		| "id"
		| "clientName"
		| "shared"
		| "openedAt"
		| "answeredAt"
		| "places"
		| "persons"
	>,
): Person[] {
	const own: Person[] = pick.shared
		? []
		: [
				{
					id: pick.id,
					label: greetingName(pick.clientName),
					openedAt: pick.openedAt,
					answeredAt: pick.answeredAt ?? null,
					opens: true,
					answers: Object.fromEntries(
						pick.places.flatMap(({ id, reaction: r }) =>
							r
								? [
										[
											id,
											{
												answer: r.answer ?? r.verdict,
												passReason: r.passReason ?? null,
												note: r.note,
											},
										] as const,
									]
								: [],
						),
					),
				},
			];
	return [
		...own,
		...(pick.persons ?? []).map((p) => ({
			id: p.id,
			label: p.name === null ? SOMEONE : greetingName(p.name),
			openedAt: p.openedAt,
			answeredAt: p.answeredAt,
			opens: p.name !== null || p.inApp,
			answers: Object.fromEntries(
				p.answers.map(({ placeId, ...a }) => [placeId, a]),
			),
		})),
	];
}

/** Each with what they said, as a place's card puts them together (`placeSaid`). */
export const saidBy = (people: readonly Person[]): PersonSaid[] =>
	people.map((who) => ({
		name: who.label === SOMEONE ? null : who.label,
		answers: Object.entries(who.answers).map(([placeId, a]) => ({
			placeId,
			...a,
		})),
	}));

/** Everybody's answers on a list's places, counted: one liked by three is three. */
export function totals(
	people: readonly Person[],
	placeIds: readonly string[],
): { liked: number; maybe: number; notes: number } {
	const all = people.flatMap((who) =>
		placeIds.flatMap((id) => who.answers[id] ?? []),
	);
	return {
		liked: all.filter((a) => a.answer === "like").length,
		maybe: all.filter((a) => a.answer === "maybe").length,
		notes: all.filter((a) => a.note).length,
	};
}

/** Where a link for several stands: "2 of 3 sent a shortlist". */
export function peopleSummary(p: PickListItem, now = Date.now()): string {
	const { all, opened, sent } = p.people ?? { all: 0, opened: 0, sent: 0 };
	if (p.closed) return `Closed · sent ${ago(p.createdAt, now)}`;
	if (opened === 0) {
		return p.draft
			? `Made ${ago(p.createdAt, now)} · not sent yet`
			: `Sent ${ago(p.createdAt, now)} · not opened yet`;
	}
	return sent === 0
		? `${opened} of ${all} opened it`
		: `${sent} of ${all} sent a shortlist`;
}

/** The title of a link's page: "4 communities". */
export const linkName = (p: Pick<PickListItem, "communities" | "cities">) =>
	placesWords(p.communities, p.cities ?? 0);

/**
 * The lists as the agent manages them: one a send. A person's list under a
 * link, or beside a client's, is on that one's page and on their own.
 */
export const ownLists = (picks: readonly PickListItem[]) =>
	picks.filter((p) => !p.fromId);
