/**
 * `/compare-areas?slugs=greater-atlanta-ga,greater-seattle-wa` — saved metro
 * areas side by side, on the communities' screen (phase1553). Pushed from the
 * Saved tab. What each tab says is `lib/area/compare-rows.ts`; the drawing is
 * `/demos/compare-v9`.
 */
import type { AreaDetailDTO, AreaFactTopic } from "@percho/shared/area";
import { useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { useTradeOff } from "../components/community/Facts";
import { CountyCard, MonthsCard } from "../components/compare/AreaCharts";
import {
	CompareScreen,
	FactsTab,
	useCompared,
} from "../components/compare/CompareScreen";
import {
	Chips,
	Foot,
	SectionsCard,
	type TabPlace,
} from "../components/compare/CompareTabs";
import { areaDetailUrl } from "../lib/api/base";
import {
	AREA_COMPARE_MAX,
	AREA_COMPARE_MIN,
	areaFactsOf,
	areaNumberSections,
	areaTopicFacts,
	areaTopics,
	countiesView,
	monthsView,
} from "../lib/area/compare-rows";
import { openPlace } from "../lib/place/open-card";

type TabKey = "facts" | "numbers" | "counties" | "weather";

export default function CompareAreasScreen() {
	const { slugs } = useLocalSearchParams<{ slugs?: string }>();
	const { state, retry } = useCompared<AreaDetailDTO>(slugs, {
		kind: "area",
		min: AREA_COMPARE_MIN,
		max: AREA_COMPARE_MAX,
		url: areaDetailUrl,
	});
	const [tab, setTab] = useState<TabKey>("facts");
	/** The topic of the Facts, once the buyer has tapped one. */
	const [picked, setPicked] = useState<AreaFactTopic | null>(null);
	const tradeOff = useTradeOff("tab");

	const areas = state.status === "ready" ? state.places : null;
	const view = useMemo(
		() =>
			areas
				? {
						topics: areaTopics(areas),
						facts: areas.map(areaFactsOf),
						numbers: areaNumberSections(areas),
						counties: countiesView(areas),
						months: monthsView(areas),
					}
				: null,
		[areas],
	);
	const topic = picked ?? view?.topics[0]?.key ?? null;
	const places: TabPlace[] = (areas ?? []).map((a) => ({
		id: a.slug,
		slug: a.slug,
		name: a.name,
		under: a.state,
		...(a.posterUrl ? { thumbUrl: a.posterUrl } : {}),
	}));

	return (
		<CompareScreen
			status={state.status}
			failed="Couldn’t load these metro areas."
			onRetry={retry}
			places={places}
			onOpen={(slug) =>
				void openPlace(
					places.map((p) => `/area/${p.slug}`),
					`/area/${slug}`,
					"saved",
				)
			}
			tabs={[
				{ key: "facts", label: tradeOff },
				{ key: "numbers", label: "Numbers" },
				...(view?.counties
					? [{ key: "counties" as const, label: "Counties" }]
					: []),
				...(view?.months
					? [{ key: "weather" as const, label: "Weather" }]
					: []),
			]}
			tab={tab}
			onTab={setTab}
		>
			{view && areas && tab === "facts" && (
				<>
					{topic && (
						<Chips
							onGrey
							options={view.topics}
							value={topic}
							onChange={setPicked}
						/>
					)}
					<FactsTab
						places={places}
						facts={view.facts}
						{...(topic
							? { faces: areas.map((a) => areaTopicFacts(a, topic)) }
							: {})}
						limit={null}
					/>
				</>
			)}
			{view && tab === "numbers" && (
				<>
					<SectionsCard sections={view.numbers} count={places.length} />
					<Foot>
						A longer bar is a larger figure; green is the one worth having, and
						a row with no green has no better end. Insurance is for the same
						home everywhere, in 2024.
					</Foot>
				</>
			)}
			{view?.counties && tab === "counties" && (
				<>
					{view.counties.price && (
						<CountyCard
							title="Price, county by county"
							aside="median price"
							scale={view.counties.price}
							tall={280}
						/>
					)}
					{view.counties.commute && (
						<CountyCard
							title="Trip to work, county by county"
							aside="minutes"
							scale={view.counties.commute}
							tall={230}
						/>
					)}
					<Foot>{view.counties.source}</Foot>
				</>
			)}
			{view?.months && tab === "weather" && (
				<>
					<MonthsCard view={view.months} />
					<Foot>A normal year at each area’s main airport.</Foot>
					{!!view.months.source && <Foot>{view.months.source}</Foot>}
				</>
			)}
		</CompareScreen>
	);
}
