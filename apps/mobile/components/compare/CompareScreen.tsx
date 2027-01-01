/**
 * The side-by-side's screen, whatever stands on it — communities, cities,
 * metro areas (phase1553): the places' photographs with their names under
 * them, then tabs that stay pinned with the names, then the tab's cards.
 *
 * A route gives it the places it has loaded (`useCompared`), its tabs, and
 * what each tab holds. `CompareTabs.tsx` draws the rows.
 */
import { router } from "expo-router";
import { type ReactNode, useEffect, useState } from "react";
import {
	ActivityIndicator,
	Pressable,
	ScrollView,
	StyleSheet,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { PlaceFacts } from "../../lib/community/compare-rows";
import { keepWords } from "../../lib/lang/served";
import type { CompareOpenEvent } from "../../lib/usage/events";
import { trackUsage } from "../../lib/usage/track";
import { useLangStore } from "../../state/lang";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";
import { FactsCard, FactsSheet } from "../community/Facts";
import { PageBar, PageTitle } from "../page-bar/PageBar";
import { Foot, PlacePhotos, type TabPlace, TabsBar } from "./CompareTabs";

/** A place's facts a side, on the first tab. The rest are behind "All N ›". */
const FACE = 3;

export type Compared<T> =
	| { status: "loading" }
	| { status: "ready"; places: T[] }
	| { status: "error" };

/**
 * The places' own pages, fetched together (the store keeps ids only). One
 * column is not a comparison: a place that 404s drops out, and if that leaves
 * fewer than `min` the screen says so.
 */
export function useCompared<T>(
	ids: string | undefined,
	{
		kind,
		min,
		max,
		url,
	}: {
		kind: CompareOpenEvent["kind"];
		min: number;
		max: number;
		url: (id: string) => string;
	},
): { state: Compared<T>; retry: () => void } {
	const key = (ids ?? "")
		.split(",")
		.map((s) => s.trim())
		.filter(Boolean)
		.slice(0, max)
		.join(",");
	const [state, setState] = useState<Compared<T>>({ status: "loading" });
	const [nonce, setNonce] = useState(0);
	const lang = useLangStore((s) => s.lang);

	// biome-ignore lint/correctness/useExhaustiveDependencies: `nonce` is the retry trigger, `lang` is in the address; what a route passes beside the ids never changes
	useEffect(() => {
		let live = true;
		setState({ status: "loading" });
		(async () => {
			try {
				const rows = await Promise.all(
					key.split(",").map(async (id) => {
						const res = await fetch(url(id));
						if (!res.ok) return null;
						const place: unknown = await res.json();
						keepWords(place);
						return place as T;
					}),
				);
				if (!live) return;
				const places = rows.filter(
					(r): r is NonNullable<typeof r> => r !== null,
				);
				if (places.length >= min) {
					trackUsage({ type: "compare_open", kind, places: places.length });
					setState({ status: "ready", places });
				} else setState({ status: "error" });
			} catch {
				if (live) setState({ status: "error" });
			}
		})();
		return () => {
			live = false;
		};
	}, [key, nonce, lang]);

	return { state, retry: () => setNonce((n) => n + 1) };
}

export function CompareScreen<T extends string>({
	status,
	failed,
	onRetry,
	places,
	onOpen,
	tabs,
	tab,
	onTab,
	children,
}: {
	status: Compared<unknown>["status"];
	/** Said when the places did not load. */
	failed: string;
	onRetry: () => void;
	places: readonly TabPlace[];
	onOpen: (id: string) => void;
	/** The first is the facts', which stand a card a place and have no lanes. */
	tabs: readonly { key: T; label: string }[];
	tab: T;
	onTab: (tab: T) => void;
	children: ReactNode;
}) {
	const insets = useSafeAreaInsets();
	return (
		<View style={styles.screen}>
			{/* The way back carries no word: "‹ Saved" beside the title read as
			    one phrase, "Saved Compare" (owner, phase388). */}
			<PageBar onBack={() => router.back()} />

			{status === "loading" && (
				<View style={styles.center}>
					<ActivityIndicator color={colors.ink2} />
				</View>
			)}
			{status === "error" && (
				<View style={styles.center}>
					<Text style={styles.body}>{failed}</Text>
					<Pressable
						style={styles.btn}
						onPress={onRetry}
						accessibilityRole="button"
					>
						<Text style={styles.btnTxt}>Try again</Text>
					</Pressable>
				</View>
			)}
			{status === "ready" && (
				<ScrollView
					style={styles.pane}
					contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
					// The tabs, and the places' names in their lanes, stay under the bar.
					stickyHeaderIndices={[1]}
					showsVerticalScrollIndicator={false}
					// The payment's boxes are typed in, low on the page.
					automaticallyAdjustKeyboardInsets
					keyboardShouldPersistTaps="handled"
				>
					<View style={styles.head}>
						<View style={styles.title}>
							<PageTitle flush>Compare</PageTitle>
						</View>
						<PlacePhotos places={places} onOpen={onOpen} />
					</View>
					<TabsBar
						tabs={tabs}
						value={tab}
						onChange={(next) => {
							if (next === tab) return;
							trackUsage({
								type: "compare_tab",
								tab: next,
								places: places.length,
							});
							onTab(next);
						}}
						names={tab === tabs[0]?.key ? undefined : places.map((p) => p.name)}
					/>
					<View>{children}</View>
				</ScrollView>
			)}
		</View>
	);
}

/** The first tab: a card a place, its facts under their three heads. */
export function FactsTab({
	places,
	facts,
	faces,
	limit = FACE,
}: {
	places: readonly TabPlace[];
	/** Every fact of each place: what its sheet holds. */
	facts: readonly PlaceFacts[];
	/** What its card prints, where that is a part of them: one topic's. */
	faces?: readonly PlaceFacts[];
	/** How many lines a head; null: all of them. */
	limit?: number | null;
}) {
	/** The place whose facts are open on the sheet. */
	const [open, setOpen] = useState<number | null>(null);
	const none: PlaceFacts = { good: [], watch: [] };
	return (
		<>
			{places.map((p, i) => (
				<View key={p.id} style={styles.fact}>
					<FactsCard
						name={p.name}
						thumbUrl={p.thumbUrl}
						facts={facts[i] ?? none}
						face={(faces ?? facts)[i] ?? none}
						{...(limit === null ? {} : { limit })}
						onOpen={() => {
							trackUsage({
								type: "facts_open",
								from: "compare",
								place: p.slug,
							});
							setOpen(i);
						}}
					/>
				</View>
			))}
			<Foot>Tap All for every fact, the reason and where it comes from.</Foot>
			<FactsSheet
				name={open !== null ? (places[open]?.name ?? null) : null}
				facts={(open !== null ? facts[open] : undefined) ?? none}
				onClose={() => setOpen(null)}
			/>
		</>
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
