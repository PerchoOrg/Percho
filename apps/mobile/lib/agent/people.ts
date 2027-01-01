/**
 * The people of one list (phase1636): those a link for several was made for and
 * those who opened it, or a client and whoever else opened their link. Each
 * with their own answers, side by side on the list's page. Pure.
 */
import { greetingName, placesWords } from "@percho/shared/picks";
import type { PickDetail, PickListItem, PickPerson } from "./api";
import { ago } from "./picks";

type Answer = Omit<PickPerson["answers"][number], "placeId">;

export type Person = {
	/** Their own list, which opens their page. */
	id: string;
	/** "Lily"; "Someone" until they say. */
	label: string;
	answers: Record<string, Answer>;
	openedAt: string | null;
	/** Somebody with a page: they have a name, or an account. */
	opens: boolean;
};

/** A client first on their own list; on a link, its people as the server has them. */
export function peopleOf(
	pick: Pick<
		PickDetail,
		"id" | "clientName" | "shared" | "openedAt" | "places" | "persons"
	>,
): Person[] {
	const own: Person[] = pick.shared
		? []
		: [
				{
					id: pick.id,
					label: greetingName(pick.clientName),
					openedAt: pick.openedAt,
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
			label: p.name === null ? "Someone" : greetingName(p.name),
			openedAt: p.openedAt,
			opens: p.name !== null || p.inApp,
			answers: Object.fromEntries(
				p.answers.map(({ placeId, ...a }) => [placeId, a]),
			),
		})),
	];
}

/** What they wrote, place by place, with why a place was passed. */
export function notesOf(pick: Parameters<typeof peopleOf>[0]) {
	return peopleOf(pick).flatMap((who) =>
		pick.places.flatMap((p) => {
			const a = who.answers[p.id];
			const reason = a?.answer === "pass" ? a.passReason : null;
			return a && (a.note || reason)
				? [{ who, place: p.name, note: a.note, reason }]
				: [];
		}),
	);
}

/** Of a link's people, those it has not reached yet: "Not opened yet: Mei and Tom". */
export const notOpened = (people: readonly Person[]) =>
	people.filter((p) => p.openedAt === null).map((p) => p.label);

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
