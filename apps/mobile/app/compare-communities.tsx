import {
	COMMUNITY_COMPARE_MAX,
	COMMUNITY_COMPARE_MIN,
} from "@percho/shared/community-compare";
import type { WorkPlace } from "@percho/shared/community-profile";
/**
 * `/compare-communities?ids=a,b[,c]` — 2–5 saved communities side by side.
 *
 * Pushed from the Saved tab. Each community re-fetches its detail (the store
 * keeps ids only). Tap a photograph → that community's card (phase1469).
 *
 * The screen the owner settled on 2026-12-23 (`/demos/compare-v8`, phase1210;
 * his words are in `lib/community/compare-rows.ts`): the places' photographs
 * with their names under them, then four tabs that stay pinned with the
 * names —
 *
 *   Facts      a card a place: good to know, and the trade-off
 *   Trade-off  every measure once, a bar a place
 *   Community  what the association shares
 *   Homes      what the homes are, and a month of holding one
 *
 * What a buyer told Search is used and never asked again: a budget is read
 * against what sold in each place, and their place of work is the one the
 * drive is to.
 *
 * It replaces phase386's five cards and "In short" (and, behind them, the
 * phase270 take and the phase281 table for places without a profile): seven
 * opens in three weeks, a price that was the city's, and a holding cost with
 * the HOA in one column and not the next. The city side-by-side still draws
 * the phase386 cards.
 */
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
	ActivityIndicator,
	Pressable,
	ScrollView,
	StyleSheet,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "../components/Text";
import {
	FactsCard,
	FactsSheet,
	useTradeOff,
} from "../components/community/Facts";
import {
	Foot,
	MonthCard,
	PlacePhotos,
	RowsCard,
	SectionsCard,
	type TabPlace,
	TabsBar,
} from "../components/compare/CompareTabs";
import { PageBar, PageTitle } from "../components/page-bar/PageBar";
import { communityDetailUrl, coverCardUrl } from "../lib/api/base";
import {
	communitySection,
	factsOf,
	homesSection,
	monthSection,
	tradeoffSections,
	workFor,
} from "../lib/community/compare-rows";
import type { CommunityDetailDTO } from "../lib/community/detail-dto";
import { openPlace } from "../lib/place/open-card";
import { trackUsage } from "../lib/usage/track";
import { useFinderStore } from "../state/finder";
import { colors, radii } from "../theme/tokens";
import { textStyles } from "../theme/typography";

type State =
	| { status: "loading" }
	| { status: "ready"; communities: CommunityDetailDTO[] }
	| { status: "error" };

type TabKey = "facts" | "tradeoff" | "community" | "homes";

export default function CompareCommunitiesScreen() {
	const insets = useSafeAreaInsets();
	const { ids } = useLocalSearchParams<{ ids?: string }>();
	const list = (ids ?? "")
		.split(",")
		.map((s) => s.trim())
		.filter(Boolean)
		.slice(0, COMMUNITY_COMPARE_MAX);
	const key = list.join(",");
	// What the buyer set in Search. Never asked here.
	const budget = useFinderStore((s) => s.filters.budget);
	const theirWork = useFinderStore((s) => s.filters.commute?.to ?? null);
	const [state, setState] = useState<State>({ status: "loading" });
	const [nonce, setNonce] = useState(0);
	const [tab, setTab] = useState<TabKey>("facts");
	/** The drive's place of work, once the buyer has tapped another. */
	const [pickedWork, setPickedWork] = useState<WorkPlace | null>(null);
	/** The place whose facts are open on the sheet. */
	const [sheet, setSheet] = useState<number | null>(null);

	// biome-ignore lint/correctness/useExhaustiveDependencies: `nonce` is the retry trigger; `key` stands in for `list`
	useEffect(() => {
		let live = true;
		setState({ status: "loading" });
		(async () => {
			try {
				const rows = await Promise.all(
					key.split(",").map(async (id) => {
						const res = await fetch(communityDetailUrl(id));
						if (!res.ok) return null;
						return (await res.json()) as CommunityDetailDTO;
					}),
				);
				if (!live) return;
				const ok = rows.filter((c): c is CommunityDetailDTO => c !== null);
				// One column is not a comparison. A community that 404s (delisted,
				// or a stale saved id) drops out, and if that leaves fewer than two
				// the screen says so rather than drawing a single lonely column.
				if (ok.length >= COMMUNITY_COMPARE_MIN) {
					trackUsage({
						type: "compare_open",
						kind: "community",
						places: ok.length,
					});
					setState({ status: "ready", communities: ok });
				} else {
					setState({ status: "error" });
				}
			} catch {
				if (live) setState({ status: "error" });
			}
		})();
		return () => {
			live = false;
		};
	}, [key, nonce]);

	const communities = state.status === "ready" ? state.communities : null;
	const work = useMemo(
		() =>
			pickedWork ??
			(communities ? workFor(communities, { work: theirWork }) : "perimeter"),
		[pickedWork, communities, theirWork],
	);
	const sections = useMemo(
		() =>
			communities
				? tradeoffSections(communities, work, {
						budget,
						// "Your drive" only while the row is to their own place of work.
						work: theirWork === work ? theirWork : null,
					})
				: [],
		[communities, work, budget, theirWork],
	);
	const shares = useMemo(
		() => (communities ? communitySection(communities) : null),
		[communities],
	);
	const homes = useMemo(
		() => (communities ? homesSection(communities) : []),
		[communities],
	);
	const months = useMemo(
		() => (communities ? monthSection(communities) : null),
		[communities],
	);
	const places: TabPlace[] = (communities ?? []).map((c) => ({
		id: c.id,
		name: c.name,
		city: c.city,
		...(c.heroUrl ? { thumbUrl: coverCardUrl(c.heroUrl) } : {}),
	}));
	const count = places.length;
	const tradeOff = useTradeOff("tab");
	const tabs: { key: TabKey; label: string }[] = [
		{ key: "facts", label: "Facts" },
		{ key: "tradeoff", label: tradeOff },
		{ key: "community", label: "Community" },
		{ key: "homes", label: "Homes" },
	];
	const opened = sheet !== null ? communities?.[sheet] : undefined;

	const pick = (next: TabKey) => {
		if (next === tab) return;
		trackUsage({ type: "compare_tab", tab: next, places: count });
		setTab(next);
	};

	return (
		<View style={styles.screen}>
			{/* The way back carries no word: "‹ Saved" beside the title read as
			    one phrase, "Saved Compare" (owner, phase388). */}
			<PageBar onBack={() => router.back()} />

			{state.status === "loading" && (
				<View style={styles.center}>
					<ActivityIndicator color={colors.ink2} />
				</View>
			)}
			{state.status === "error" && (
				<View style={styles.center}>
					<Text style={styles.body}>Couldn’t load these neighbourhoods.</Text>
					<Pressable
						style={styles.btn}
						onPress={() => setNonce((n) => n + 1)}
						accessibilityRole="button"
					>
						<Text style={styles.btnTxt}>Try again</Text>
					</Pressable>
				</View>
			)}

			{communities && (
				<ScrollView
					style={styles.pane}
					contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
					// The tabs, and the places' names in their lanes, stay under the bar.
					stickyHeaderIndices={[1]}
					showsVerticalScrollIndicator={false}
				>
					<View style={styles.head}>
						<View style={styles.title}>
							<PageTitle flush>Compare</PageTitle>
						</View>
						<PlacePhotos
							places={places}
							onOpen={(id) => {
								const c = communities.find((x) => x.id === id);
								if (!c) return;
								void openPlace(
									communities.map((x) => `/community/${x.slug}`),
									`/community/${c.slug}`,
									"compare",
								);
							}}
						/>
					</View>
					<TabsBar
						tabs={tabs}
						value={tab}
						onChange={pick}
						names={tab === "facts" ? undefined : places.map((p) => p.name)}
					/>
					<View>
						{tab === "facts" && (
							<>
								{communities.map((c, i) => (
									<View key={c.id} style={styles.fact}>
										<FactsCard
											name={c.name}
											thumbUrl={places[i]?.thumbUrl}
											facts={factsOf(c.profile)}
											onOpen={() => {
												trackUsage({
													type: "facts_open",
													from: "compare",
													place: c.slug,
												});
												setSheet(i);
											}}
										/>
									</View>
								))}
								<Foot>
									About the place itself, from each association’s own pages and
									our research.
								</Foot>
							</>
						)}
						{tab === "tradeoff" && (
							<>
								<SectionsCard
									sections={sections}
									count={count}
									onWork={setPickedWork}
								/>
								<Foot>
									A longer bar is a larger figure; green is the one worth
									having. Schools are the ones nearby, not an assignment. Drives
									are for a Tuesday at 8:00.
								</Foot>
							</>
						)}
						{tab === "community" && (
							<>
								{shares && (
									<RowsCard
										title="Shared by the association"
										shared={shares.shared}
										rows={shares.rows}
										count={count}
									/>
								)}
								<Foot>Named on half or more of the homes sold here.</Foot>
							</>
						)}
						{tab === "homes" && (
							<>
								{homes.length > 0 && (
									<RowsCard title="The homes" rows={homes} count={count} />
								)}
								{months && (
									<MonthCard months={months.months} best={months.best} />
								)}
								<Foot>
									From the homes sold here. The tax is worked on the typical
									home sold.
								</Foot>
							</>
						)}
					</View>
				</ScrollView>
			)}

			<FactsSheet
				name={opened ? opened.name : null}
				facts={factsOf(opened?.profile)}
				onClose={() => setSheet(null)}
			/>
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	// Grey under the tabs, a white card a question — as the home's page groups its own.
	pane: { flex: 1, backgroundColor: colors.surface2 },
	head: { backgroundColor: colors.bg },
	title: { paddingHorizontal: 16, marginBottom: 12 },
	fact: { marginHorizontal: 12, marginTop: 12 },
	center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
	body: { ...textStyles.body, color: colors.ink2 },
	btn: {
		backgroundColor: colors.cta,
		borderRadius: radii.btn,
		paddingHorizontal: 20,
		paddingVertical: 12,
	},
	btnTxt: { ...textStyles.headline, color: colors.surface },
});
