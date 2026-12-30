/**
 * `/compare-communities?ids=a,b[,c]` — 2–5 saved communities side by side.
 *
 * Pushed from the Saved tab. Tap a photograph → that community's card
 * (phase1469). The tabs, and why they are these, are in
 * `lib/community/compare-rows.ts`; the drawing is `/demos/compare-v9`.
 *
 *   Trade-off  a card a place: its perks, what is good to know, a heads up
 *   Numbers    every measure once, a bar a place
 *   Community  what the association shares, by its photographs
 *   Homes      what the homes are, and the month of owning one
 *
 * What a buyer told Search is used and never asked again: a budget is read
 * against what sold in each place, and their place of work is the one the
 * drive is to.
 */
import {
	COMMUNITY_COMPARE_MAX,
	COMMUNITY_COMPARE_MIN,
} from "@percho/shared/community-compare";
import type { WorkPlace } from "@percho/shared/community-profile";
import { useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { useTradeOff } from "../components/community/Facts";
import {
	CompareScreen,
	FactsTab,
	useCompared,
} from "../components/compare/CompareScreen";
import {
	Foot,
	RowsCard,
	SectionsCard,
	type TabPlace,
} from "../components/compare/CompareTabs";
import { PayCard } from "../components/compare/PayCard";
import { communityDetailUrl, coverCardUrl } from "../lib/api/base";
import {
	communitySection,
	factsOf,
	homesSection,
	numberSections,
	payPlaces,
	workFor,
} from "../lib/community/compare-rows";
import type { CommunityDetailDTO } from "../lib/community/detail-dto";
import { openPlace } from "../lib/place/open-card";
import { useFinderStore } from "../state/finder";

type TabKey = "facts" | "numbers" | "community" | "homes";

export default function CompareCommunitiesScreen() {
	const { ids } = useLocalSearchParams<{ ids?: string }>();
	const { state, retry } = useCompared<CommunityDetailDTO>(ids, {
		kind: "community",
		min: COMMUNITY_COMPARE_MIN,
		max: COMMUNITY_COMPARE_MAX,
		url: communityDetailUrl,
	});
	// What the buyer set in Search. Never asked here.
	const budget = useFinderStore((s) => s.filters.budget);
	const theirWork = useFinderStore((s) => s.filters.commute?.to ?? null);
	const [tab, setTab] = useState<TabKey>("facts");
	/** The drive's place of work, once the buyer has tapped another. */
	const [pickedWork, setPickedWork] = useState<WorkPlace | null>(null);
	const tradeOff = useTradeOff();

	const communities = state.status === "ready" ? state.places : null;
	const view = useMemo(() => {
		if (!communities) return null;
		const work = pickedWork ?? workFor(communities, { work: theirWork });
		return {
			numbers: numberSections(communities, work, {
				budget,
				// "Your drive" only while the row is to their own place of work.
				work: theirWork === work ? theirWork : null,
			}),
			shares: communitySection(communities),
			homes: homesSection(communities),
			pay: payPlaces(communities),
			facts: communities.map((c) => factsOf(c.profile)),
		};
	}, [communities, pickedWork, budget, theirWork]);
	const places: TabPlace[] = (communities ?? []).map((c) => ({
		id: c.id,
		slug: c.slug,
		name: c.name,
		under: c.city,
		...(c.heroUrl ? { thumbUrl: coverCardUrl(c.heroUrl) } : {}),
	}));
	const count = places.length;

	return (
		<CompareScreen
			status={state.status}
			failed="Couldn’t load these neighbourhoods."
			onRetry={retry}
			places={places}
			onOpen={(id) => {
				const c = places.find((p) => p.id === id);
				if (c)
					void openPlace(
						places.map((p) => `/community/${p.slug}`),
						`/community/${c.slug}`,
						"saved",
					);
			}}
			tabs={[
				{ key: "facts", label: tradeOff },
				{ key: "numbers", label: "Numbers" },
				{ key: "community", label: "Community" },
				{ key: "homes", label: "Homes" },
			]}
			tab={tab}
			onTab={setTab}
		>
			{view && tab === "facts" && (
				<FactsTab places={places} facts={view.facts} />
			)}
			{view && tab === "numbers" && (
				<>
					<SectionsCard
						sections={view.numbers}
						count={count}
						onDrive={setPickedWork}
					/>
					<Foot>
						A longer bar is a larger figure; green is the one worth having.
						Schools are the ones nearby, not an assignment. Crime is the whole
						city’s, reported to the FBI, never one community’s.
					</Foot>
				</>
			)}
			{view && tab === "community" && (
				<>
					{view.shares && (
						<RowsCard
							title="Shared by the association"
							shared={view.shares.shared}
							rows={view.shares.rows}
							count={count}
						/>
					)}
					<Foot>
						From the homes sold here, the photographs and each association’s own
						pages. Extra fee: a club’s, not in the HOA fee.
					</Foot>
				</>
			)}
			{view && tab === "homes" && (
				<>
					{view.homes.length > 0 && (
						<RowsCard title="The homes" rows={view.homes} count={count} />
					)}
					{view.pay.some(Boolean) && (
						<PayCard places={view.pay} basis="on the median price" />
					)}
					<Foot>
						30-year loan. Tax, insurance and HOA are filled in for each
						community.
					</Foot>
				</>
			)}
		</CompareScreen>
	);
}
