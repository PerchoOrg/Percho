/**
 * `/compare-cities?slugs=suwanee-ga,duluth-ga` — 2–5 saved cities side by
 * side, on the communities' screen (phase1553). Pushed from the Saved tab.
 * What each tab says, and on what basis, is `lib/city/compare-rows.ts`; the
 * drawing is `/demos/compare-v9`.
 */
import type { CityDetailDTO } from "@percho/shared/city";
import { useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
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
import { cityDetailUrl } from "../lib/api/base";
import {
	CITY_COMPARE_MAX,
	CITY_COMPARE_MIN,
	cityLifeSection,
	cityNumberSections,
	cityPayPlaces,
	priceBasis,
} from "../lib/city/compare-rows";
import { openPlace } from "../lib/place/open-card";
import { useFinderStore } from "../state/finder";

type TabKey = "facts" | "numbers" | "life" | "cost";

/** What the payment is worked on, by what the prices are. */
const PAY_BASIS = {
	sold: "on the median price",
	census: "on the median value",
	each: "on each city’s price",
} as const;

export default function CompareCitiesScreen() {
	const { slugs } = useLocalSearchParams<{ slugs?: string }>();
	const { state, retry } = useCompared<CityDetailDTO>(slugs, {
		kind: "city",
		min: CITY_COMPARE_MIN,
		max: CITY_COMPARE_MAX,
		url: cityDetailUrl,
	});
	// What the buyer set in Search. Never asked here.
	const work = useFinderStore((s) => s.filters.commute?.to ?? null);
	const [tab, setTab] = useState<TabKey>("facts");
	/** The drive's place, once the buyer has tapped another. */
	const [to, setTo] = useState<string | null>(null);

	const cities = state.status === "ready" ? state.places : null;
	const view = useMemo(
		() =>
			cities
				? {
						numbers: cityNumberSections(cities, { to, work }),
						life: cityLifeSection(cities),
						pay: cityPayPlaces(cities),
						basis: priceBasis(cities).basis,
						facts: cities.map((c) => c.facts ?? { good: [], watch: [] }),
					}
				: null,
		[cities, to, work],
	);
	const oneState = new Set((cities ?? []).map((c) => c.state)).size === 1;
	const places: TabPlace[] = (cities ?? []).map((c) => ({
		id: c.slug,
		slug: c.slug,
		name: c.name,
		under: [c.county ? `${c.county} County` : null, oneState ? null : c.state]
			.filter(Boolean)
			.join(", "),
		...(c.posterUrl ? { thumbUrl: c.posterUrl } : {}),
	}));
	const count = places.length;

	return (
		<CompareScreen
			status={state.status}
			failed="Couldn’t load these cities."
			onRetry={retry}
			places={places}
			onOpen={(slug) =>
				void openPlace(
					places.map((p) => `/city/${p.slug}`),
					`/city/${slug}`,
					"saved",
				)
			}
			tabs={[
				{ key: "facts", label: "Facts" },
				{ key: "numbers", label: "Numbers" },
				...(view?.life ? [{ key: "life" as const, label: "Life" }] : []),
				{ key: "cost", label: "Cost" },
			]}
			tab={tab}
			onTab={setTab}
		>
			{view && tab === "facts" && (
				<FactsTab places={places} facts={view.facts} />
			)}
			{view && tab === "numbers" && (
				<>
					<SectionsCard sections={view.numbers} count={count} onDrive={setTo} />
					<Foot>
						A longer bar is a larger figure; green is the one worth having, and
						a row with no green has no better end. Drives are the middle of a
						weekday; a range is quiet to rush. Crime is what each city’s police
						reported to the FBI.
					</Foot>
				</>
			)}
			{view?.life && tab === "life" && (
				<>
					<RowsCard
						title="Life in the city"
						rows={view.life.rows}
						count={count}
					/>
					<Foot>Places each city’s video tour shows.</Foot>
					{view.life.credits.length > 0 && (
						<Foot>{`Photos: ${view.life.credits.join(", ")}`}</Foot>
					)}
				</>
			)}
			{view && tab === "cost" && (
				<>
					<PayCard
						places={view.pay}
						basis={PAY_BASIS[view.basis]}
						marked={view.basis !== "each"}
					/>
					<Foot>
						30-year loan. Tax and insurance are filled in for each city. A
						community’s HOA fee is on its own page.
					</Foot>
				</>
			)}
		</CompareScreen>
	);
}
