/**
 * The home's page — `/listing/[id]` (phase119; rebuilt in phase543).
 *
 * Owner, 2026-12-02, with Zillow and Redfin beside it: 「home explore页面也很
 * 零散 还没有改成照片」, 「详情页房子的信息也太少了 你看看fmls传回来的data里有什么
 * 可以显示的」. Off `/demos/home-design-v5` (「做！」), top to bottom:
 *
 *   HomeTitleBar   back · the community over the city · save · more
 *   PhotoHero      every photo whole, by hand; the next two and "all photos"
 *   Head           price and its last cut, beds · baths · sqft, address,
 *                  the FMLS number and update date, the feed card's highlights
 *   FitCard        ★ locally-derived match & trade-off rows (`lib/listing/fit`)
 *   About          the agent's remarks, as written
 *   Layout         beds and baths floor by floor
 *   Monthly cost   on the home's own tax bill and HOA when the listing has them
 *   Inside         kitchen, primary bath, floors, fireplaces, appliances
 *   Outside        lot, porch, parking, heating and cooling
 *   Schools        the three the listing names
 *   Living in …    the home's community, and what the listing says it has
 *   Price history  listed, and the last change
 *   Listed by      agent, brokerage, their numbers
 *   FMLS           the detail disclosure — the only place the page carries
 *                  FMLS's terms
 *   ActionDock     ✕ / save / Request a tour
 *
 * Every card can be independently absent — absence over placeholder, always.
 * A listing with no FMLS facts (`detail.home`) keeps the head, fit, remarks,
 * cost and the nearest-schools block it always had.
 *
 * Left out, their components still in the repo: the film slide and the
 * cover-cropped carousel (`MediaCarousel`), the rent-out block (`RoiBlock`),
 * the saved-homes rail (`CompareRail`), the six-fact grid (`FactsBlock`), the
 * collapsed bar with its tabs (`CollapsedAppBar`) and the placement-fee
 * paragraph.
 */
import { fmlsNumberLabel } from "@percho/shared/fmls";
import type { InsightTheme } from "@percho/shared/insights";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
	Pressable,
	ScrollView,
	Share,
	StyleSheet,
	Text,
	View,
	useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BottomSheet } from "../../components/BottomSheet";
import { FmlsDisclosure } from "../../components/FmlsDisclosure";
import { FmlsListingTag } from "../../components/FmlsListingTag";
import { ActionDock } from "../../components/listing/explore/ActionDock";
import { CostBlock } from "../../components/listing/explore/CostBlock";
import { FitCard } from "../../components/listing/explore/FitCard";
import { InsightRail } from "../../components/listing/explore/InsightRail";
import { SchoolsBlock } from "../../components/listing/explore/SchoolsBlock";
import { TourRequestSheet } from "../../components/listing/explore/TourRequestSheet";
import {
	AboutCard,
	Chips,
	HistoryCard,
	HomeCard,
	LayoutCard,
	ListedByCard,
	LivingInCard,
	RowsCard,
	SchoolsCard,
	useCommunity,
} from "../../components/listing/home/HomeCards";
import {
	PhotoColumn,
	PhotoHero,
} from "../../components/listing/home/HomePhotos";
import { HomeTitleBar } from "../../components/listing/home/HomeTitleBar";
import { PageBar } from "../../components/page-bar/PageBar";
import { useHomesOn } from "../../hooks/use-test-homes";
import { assumptionLine, buildCost } from "../../lib/listing/cost";
import { useListingDetail } from "../../lib/listing/detail-dto";
import {
	buildDockActionEvent,
	buildExploreOpenEvent,
	buildFitDwellEvent,
	buildInsightFocusEvent,
	buildInsightSourceTapEvent,
	buildInsightVerifyTapEvent,
	buildMediaSwipeEvent,
	buildPhotoFullscreenEvent,
	buildTradeoffVoteEvent,
} from "../../lib/listing/explore-events";
import { deriveFit } from "../../lib/listing/fit";
import {
	areaLine,
	bathsLabel,
	costNotes,
	historyRows,
	insideRows,
	layoutRows,
	outsideRows,
	priceCut,
	schoolRows,
} from "../../lib/listing/home";
import { rankInsights, summarizeKinds } from "../../lib/listing/insights";
import {
	DEFAULT_DOWN_FRACTION,
	formatUsd,
	parseHoaMonthlyUsd,
} from "../../lib/listing/monthly";
import { useRates } from "../../lib/listing/rates";
import { buildRoomGroups } from "../../lib/listing/rooms";
import { useListingSummaries } from "../../lib/listing/summaries";
import { LISTINGS_IN_APP } from "../../lib/listings-in-app";
import { openLink } from "../../lib/open-link";
import { useAuthStore } from "../../state/auth";
import { useEventQueue } from "../../state/event-queue";
import { useFeedSession } from "../../state/feed-session";
import { useFunnelStore } from "../../state/funnel";
import { useInsightAffinity } from "../../state/insight-affinity";
import { useSavedStore } from "../../state/saved";
import { colors, explore, fonts } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/**
 * The feed's geo-unit id for a city — MUST mirror the server's `citySlug`
 * (`app/api/mobile/feed/route.ts`), because `SignalState.geo` is keyed by it.
 */
function cityGeoUnitId(city: string, state: string): string {
	return `city:${`${city}-${state}`
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "")}`;
}

/**
 * The communities-only build (`lib/listings-in-app.ts`) has no home screens:
 * a `percho://listing/…` link, or a save left by an earlier build, lands on
 * the feed instead of opening one.
 */
export default function ListingRoute() {
	// The home tester's homes (phase523.2) have a page to open — once the
	// session is read; until then, nothing rather than a redirect away.
	const homesOn = useHomesOn();
	if (LISTINGS_IN_APP || homesOn) return <ListingExploreScreen />;
	if (homesOn === undefined) return null;
	return <Redirect href="/feed" />;
}

function ListingExploreScreen() {
	// `community` is the name the feed card already showed, so the title does
	// not wait for the community's own fetch.
	const params = useLocalSearchParams<{ id?: string; community?: string }>();
	const insets = useSafeAreaInsets();
	const { width, height: screenH } = useWindowDimensions();
	const state = useListingDetail(params.id);
	const rate = useRates();
	const community = useCommunity(
		state.status === "ready" ? state.detail.communityId : undefined,
	);

	// ——— stores ———
	const enqueue = useEventQueue((s) => s.enqueue);
	const takeSeq = useEventQueue((s) => s.takeSeq);
	const funnelStage = useFunnelStore((s) => s.stage);
	const savedItems = useSavedStore((s) => s.items);
	const toggleSaved = useSavedStore((s) => s.toggle);
	const insightAffinity = useInsightAffinity((s) => s.focus);
	const bumpInsightAffinity = useInsightAffinity((s) => s.bump);
	const seenListingCount = useFeedSession((s) => s.seenListingIds.length);
	const geoSignals = useFeedSession((s) => s.signals.geo);

	const listingId = params.id ?? "";

	/** Shared event context. A function so `seq` is reserved at emit time. */
	const ctx = useCallback(
		() => ({
			seq: takeSeq(),
			at: Date.now(),
			funnelStage,
			listingId,
		}),
		[takeSeq, funnelStage, listingId],
	);

	/** §5 `explore_open` — once per arrival, not per render. */
	useEffect(() => {
		if (!listingId) return;
		enqueue(buildExploreOpenEvent(ctx()));
	}, [listingId, enqueue, ctx]);

	// ——— saves → summaries (rail + fit inputs). Listing saves only: the v2
	// store also holds communities, which no listing endpoint can resolve. ———
	const savedListingIds = savedItems
		.filter((item) => item.kind === "listing")
		.map((item) => item.id);
	const summaries = useListingSummaries(savedListingIds);

	// ——— overlays ———
	const [viewerIndex, setViewerIndex] = useState<number | null>(null);
	const [moreOpen, setMoreOpen] = useState(false);
	const [tourOpen, setTourOpen] = useState(false);

	// ——— vote (optimistic; the offline-durable queue reports behind it) ———
	const [vote, setVote] = useState<"worth" | "not" | null>(null);

	// ——— scroll bookkeeping: fit dwell ———

	const fitSpan = useRef<{ y: number; h: number } | null>(null);
	const fitShownAt = useRef<number | null>(null);
	const fitDwellMs = useRef(0);

	const settleFitDwell = useCallback((visible: boolean) => {
		const now = Date.now();
		if (visible && fitShownAt.current === null) fitShownAt.current = now;
		if (!visible && fitShownAt.current !== null) {
			fitDwellMs.current += now - fitShownAt.current;
			fitShownAt.current = null;
		}
	}, []);

	/**
	 * §5 `fit_dwell`, emitted once when the page is left. The emitter lives in
	 * a ref so the unmount effect can stay mount-scoped without closing over a
	 * stale `ctx` (the same staleness class DEVLOG 2026-08-23 records).
	 */
	const emitFitDwell = useRef(() => {});
	emitFitDwell.current = () => {
		settleFitDwell(false);
		const e = buildFitDwellEvent(ctx(), { ms: fitDwellMs.current });
		if (e) enqueue(e);
	};
	useEffect(() => () => emitFitDwell.current(), []);

	const handleScroll = (y: number) => {
		// Fit dwell: visible while any part of the card is inside the viewport.
		const span = fitSpan.current;
		if (span) settleFitDwell(span.y < y + screenH && span.y + span.h > y);
	};

	// Not drawn yet: the page bar alone over the message, so there is a way
	// back before the home's own title bar (phase915).
	if (state.status === "loading") {
		return (
			<View style={styles.wait}>
				<PageBar onBack={() => router.back()} />
				<View style={styles.center}>
					<Text style={styles.dim}>Loading…</Text>
				</View>
			</View>
		);
	}

	if (state.status === "missing") {
		return (
			<View style={styles.wait}>
				<PageBar onBack={() => router.back()} />
				<View style={styles.center}>
					<Text style={styles.centerTitle}>This home is no longer listed.</Text>
				</View>
			</View>
		);
	}

	if (state.status === "error") {
		return (
			<View style={styles.wait}>
				<PageBar onBack={() => router.back()} />
				<View style={styles.center}>
					<Text style={styles.centerTitle}>Couldn't load this home.</Text>
					<Text style={styles.dim}>{state.message}</Text>
					<Pressable onPress={state.reload} style={styles.backBtn}>
						<Text style={styles.backLabel}>Try again</Text>
					</Pressable>
				</View>
			</View>
		);
	}

	const { detail } = state;
	const home = detail.home;
	const saved = savedItems.some((item) => item.id === detail.id);
	const rooms = buildRoomGroups(detail.photos);

	// Saves other than this home — comparing a home to itself teaches nothing.
	const otherSaves = summaries.filter((s) => s.id !== detail.id);

	const citySignal = geoSignals.find(
		(g) => g.unitId === cityGeoUnitId(detail.city, detail.state),
	);
	const fit = deriveFit({
		...(detail.price !== undefined ? { price: detail.price } : {}),
		...(detail.sqft !== undefined ? { sqft: detail.sqft } : {}),
		...(detail.beds !== undefined ? { beds: detail.beds } : {}),
		city: detail.city,
		saves: otherSaves,
		seenListingCount,
		...(citySignal
			? { citySignal: { right: citySignal.right, left: citySignal.left } }
			: {}),
	});

	// The home's own HOA and tax bill when the listing has them; the parsed
	// text and the default rate when it does not.
	const hoaMonthlyUsd =
		home?.hoa?.annualUsd !== undefined
			? home.hoa.annualUsd / 12
			: parseHoaMonthlyUsd(detail.hoaRaw);
	const ownTax = home?.taxAnnualUsd !== undefined;
	const cost =
		detail.price !== undefined
			? buildCost({
					priceUsd: detail.price,
					annualRate: rate.annualRate,
					downFraction: DEFAULT_DOWN_FRACTION,
					...(hoaMonthlyUsd !== undefined ? { hoaMonthlyUsd } : {}),
					...(home?.taxAnnualUsd !== undefined
						? { annualTaxUsd: home.taxAnnualUsd }
						: {}),
				})
			: null;

	// "After you move in" (phase130): approved cards, ranked by weight and this
	// buyer's theme affinity. Empty → the section is absent.
	const insights = rankInsights(detail.insights ?? [], insightAffinity);
	const insightSummary = summarizeKinds(insights);

	const specs = [
		detail.beds !== undefined ? `${detail.beds} bd` : null,
		bathsLabel(detail) ?? null,
		detail.sqft !== undefined
			? `${detail.sqft.toLocaleString("en-US")} sqft`
			: null,
	]
		.filter((s): s is string => s !== null)
		.join(" · ");

	const pricePerSqft =
		detail.price !== undefined && detail.sqft !== undefined && detail.sqft > 0
			? Math.round(detail.price / detail.sqft)
			: undefined;
	const daysOnMarket = home?.daysOnMarket ?? detail.daysOnMarket;
	const cut = priceCut(detail);

	const priceTitle =
		detail.price !== undefined ? formatUsd(detail.price) : detail.address;
	const cityLine = `${detail.city}, ${detail.state}`;
	const communityName = community?.name ?? params.community;

	const lot =
		detail.lotSizeRaw ??
		(detail.lotSizeAcres !== undefined
			? `${detail.lotSizeAcres} acres`
			: undefined);
	const outside = [
		...(lot ? [{ label: "Lot size", value: lot }] : []),
		...(detail.yearBuilt !== undefined
			? [{ label: "Built", value: String(detail.yearBuilt) }]
			: []),
		...outsideRows(home),
	];
	const listingSchools = schoolRows(detail);
	const marketLine = [
		daysOnMarket !== undefined
			? `${daysOnMarket} ${daysOnMarket === 1 ? "day" : "days"} on the market`
			: null,
		pricePerSqft !== undefined ? `$${pricePerSqft} per sqft` : null,
	]
		.filter((s): s is string => s !== null)
		.join(" · ");

	const toggleSave = (surface: "dock" | "hero") => {
		const nowSaved = toggleSaved(detail.id, "listing");
		if (surface === "dock") {
			enqueue(
				buildDockActionEvent(ctx(), { action: nowSaved ? "save" : "unsave" }),
			);
		}
	};

	const openPhotos = (photoIndex: number) => {
		setViewerIndex(photoIndex);
		enqueue(
			buildPhotoFullscreenEvent(ctx(), {
				index: photoIndex,
				room: rooms.keyByIndex[photoIndex] ?? "other",
			}),
		);
	};
	const shareUrl = detail.shareUrl;

	return (
		<View style={styles.screen}>
			<HomeTitleBar
				title={communityName ?? cityLine}
				{...(communityName ? { subtitle: cityLine } : {})}
				saved={saved}
				topInset={insets.top}
				onBack={() => router.back()}
				onToggleSave={() => toggleSave("hero")}
				onMore={() => setMoreOpen(true)}
			/>
			<ScrollView
				contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}
				showsVerticalScrollIndicator={false}
				scrollEventThrottle={64}
				onScroll={(e) => handleScroll(e.nativeEvent.contentOffset.y)}
			>
				<PhotoHero
					photos={detail.photos}
					width={width}
					{...(home?.status ? { status: home.status } : {})}
					onOpen={openPhotos}
					onSwipe={(index) =>
						enqueue(
							buildMediaSwipeEvent(ctx(), {
								index,
								room: rooms.keyByIndex[index] ?? "other",
								dwellMs: 0,
							}),
						)
					}
				/>

				{/* ——— Head ——— */}
				<View style={styles.head}>
					<View style={styles.priceRow}>
						<Text style={styles.price}>{priceTitle}</Text>
						{cut && (
							<View style={styles.cut}>
								<Text style={styles.cutText}>
									{`↓ ${formatUsd(cut.amountUsd)}${cut.on ? ` · ${cut.on}` : ""}`}
								</Text>
							</View>
						)}
					</View>
					{!!specs && <Text style={styles.specs}>{specs}</Text>}
					<Text style={styles.address}>
						{detail.address}, {cityLine}
						{detail.zip ? ` ${detail.zip}` : ""}
					</Text>
					{/* FMLS number and update date with the listing (13.7.b, 12.3(h)) */}
					<FmlsListingTag
						mlsNumber={detail.mlsNumber}
						updatedAt={detail.fmlsUpdatedAt}
						status={detail.fmlsStatus}
						tone="dark"
						style={styles.fmlsTag}
					/>
					<Chips items={detail.highlights ?? []} />
				</View>

				{/* ——— FitCard — absent when underivable, never faked ——— */}
				{fit && (
					<View
						style={styles.fit}
						onLayout={(e) => {
							fitSpan.current = {
								y: e.nativeEvent.layout.y,
								h: e.nativeEvent.layout.height,
							};
						}}
					>
						<FitCard
							fit={fit}
							vote={vote}
							onVote={(value) => {
								setVote(value);
								if (fit.question) {
									enqueue(
										buildTradeoffVoteEvent(ctx(), {
											axis: fit.question.axis,
											value,
										}),
									);
								}
							}}
						/>
					</View>
				)}

				<AboutCard paragraphs={detail.description ?? []} />

				<LayoutCard
					rows={layoutRows(home)}
					{...(areaLine(home) ? { areaLine: areaLine(home) } : {})}
				/>

				{cost && (
					<HomeCard title="Monthly cost">
						<CostBlock
							cost={cost}
							assumptionLine={assumptionLine({
								downFraction: DEFAULT_DOWN_FRACTION,
								annualRate: rate.annualRate,
								rateAsOf: rate.asOf,
								...(ownTax ? { ownTax } : {}),
							})}
						/>
						{costNotes(home).map((line) => (
							<Text key={line} style={styles.costNote}>
								{line}
							</Text>
						))}
					</HomeCard>
				)}

				<RowsCard title="Inside" rows={insideRows(home)} />
				<RowsCard title="Outside & parking" rows={outside} />

				{/* The schools the listing names; without them, the nearest ones. */}
				{listingSchools.length > 0 ? (
					<SchoolsCard rows={listingSchools} />
				) : (
					detail.schools &&
					detail.schools.length > 0 && (
						<HomeCard title="Schools">
							<SchoolsBlock schools={detail.schools} />
						</HomeCard>
					)
				)}

				<LivingInCard
					community={community}
					{...(home?.communityFeatures
						? { features: home.communityFeatures }
						: {})}
					{...(home?.communityUnits ? { units: home.communityUnits } : {})}
					onOpen={(slug) => router.push(`/community/${slug}`)}
				/>

				{/* ——— After you move in (phase130) — absent when no approved card ——— */}
				{insights.length > 0 && (
					<HomeCard title="After you move in">
						<InsightRail
							insights={insights}
							summary={insightSummary}
							onFocus={(card, index) => {
								bumpInsightAffinity(card.theme as InsightTheme);
								enqueue(
									buildInsightFocusEvent(ctx(), {
										insightId: card.id,
										index,
										theme: card.theme,
									}),
								);
							}}
							onVerify={(card) =>
								enqueue(
									buildInsightVerifyTapEvent(ctx(), { insightId: card.id }),
								)
							}
							onSource={(card, basisIndex, url) => {
								enqueue(
									buildInsightSourceTapEvent(ctx(), {
										insightId: card.id,
										basisIndex,
									}),
								);
								void openLink(url);
							}}
						/>
					</HomeCard>
				)}

				<HistoryCard
					rows={historyRows(detail)}
					{...(marketLine ? { footLine: marketLine } : {})}
				/>

				<ListedByCard
					{...(detail.listAgentName ? { agent: detail.listAgentName } : {})}
					{...(detail.listOfficeName ? { office: detail.listOfficeName } : {})}
					{...(home?.agentPhone ? { agentPhone: home.agentPhone } : {})}
					{...(home?.officePhone ? { officePhone: home.officePhone } : {})}
					{...(home?.virtualTourUrl ? { tourUrl: home.virtualTourUrl } : {})}
				/>

				{/* ——— FMLS: the detail disclosure (13.7(e)2) closes the page; the
				    number sits in the head ——— */}
				{!!fmlsNumberLabel(detail.mlsNumber) && (
					<View style={styles.fmls}>
						<FmlsDisclosure variant="detail" />
					</View>
				)}
			</ScrollView>

			<ActionDock
				saved={saved}
				bottomInset={insets.bottom}
				onPass={() => {
					enqueue(buildDockActionEvent(ctx(), { action: "pass" }));
					router.back();
				}}
				onToggleSave={() => toggleSave("dock")}
				onTour={() => {
					enqueue(buildDockActionEvent(ctx(), { action: "tour" }));
					// Same gate as saving: a tour request is contact, and the
					// sheet prefills from the account.
					if (!useAuthStore.getState().session) {
						router.push("/auth");
						return;
					}
					setTourOpen(true);
				}}
			/>

			{/* Overlays — mounted only while open (see DEVLOG 2026-07-27). */}
			{moreOpen && (
				<BottomSheet visible onClose={() => setMoreOpen(false)}>
					<View style={styles.moreList}>
						{!!shareUrl && (
							<Pressable
								style={styles.moreRow}
								accessibilityRole="button"
								onPress={() => {
									setMoreOpen(false);
									Share.share({
										message: `${detail.address}, ${detail.city} — ${shareUrl}`,
										url: shareUrl,
									}).catch(() => {});
								}}
							>
								<Text style={styles.moreLabel}>Share this home</Text>
							</Pressable>
						)}
						{community && (
							<Pressable
								style={styles.moreRow}
								accessibilityRole="button"
								onPress={() => {
									setMoreOpen(false);
									router.push(`/community/${community.slug}`);
								}}
							>
								<Text style={styles.moreLabel} numberOfLines={1}>
									{`About ${community.name}`}
								</Text>
							</Pressable>
						)}
						<Pressable
							style={styles.moreRow}
							accessibilityRole="button"
							onPress={() => {
								setMoreOpen(false);
								void openLink(
									`mailto:hello@percho.co?subject=${encodeURIComponent(
										`Problem with ${detail.address}`,
									)}`,
								);
							}}
						>
							<Text style={styles.moreLabel}>Report a problem</Text>
						</Pressable>
					</View>
				</BottomSheet>
			)}
			{tourOpen && (
				<TourRequestSheet
					listingId={detail.id}
					address={detail.address}
					onClose={() => setTourOpen(false)}
				/>
			)}
			{viewerIndex !== null && (
				<PhotoColumn
					photos={detail.photos}
					width={width}
					topInset={insets.top}
					initialIndex={viewerIndex}
					onClose={() => setViewerIndex(null)}
				/>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	/** Grey under white cards, so each card is its own (phase546). */
	screen: { flex: 1, backgroundColor: colors.surface2 },
	wait: { flex: 1, backgroundColor: explore.bg },
	center: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		gap: 10,
		padding: 24,
		backgroundColor: explore.bg,
	},
	centerTitle: {
		fontSize: 17,
		fontWeight: "700",
		color: explore.ink,
		textAlign: "center",
		fontFamily: fonts.ui,
	},
	dim: { fontSize: 15, color: explore.ink2, fontFamily: fonts.ui },
	backBtn: {
		minHeight: 44,
		justifyContent: "center",
		paddingHorizontal: 20,
		borderRadius: 999,
		backgroundColor: explore.chip,
	},
	backLabel: {
		fontSize: 15,
		fontWeight: "600",
		color: explore.ink,
		fontFamily: fonts.ui,
	},
	head: {
		paddingHorizontal: 18,
		paddingTop: 16,
		paddingBottom: 16,
		backgroundColor: colors.surface,
	},
	priceRow: {
		flexDirection: "row",
		alignItems: "center",
		flexWrap: "wrap",
		gap: 10,
	},
	price: {
		fontSize: 32,
		fontWeight: "700",
		letterSpacing: -1.1,
		// The app's green, as the figures over a feed card are (phase546).
		color: colors.accent,
		fontFamily: fonts.ui,
		fontVariant: ["tabular-nums"],
	},
	cut: {
		minHeight: 24,
		paddingHorizontal: 9,
		borderRadius: 12,
		justifyContent: "center",
		backgroundColor: explore.posBg,
	},
	cutText: { ...textStyles.note, fontWeight: "600", color: explore.posInk },
	specs: {
		fontSize: 16,
		fontWeight: "600",
		color: explore.ink,
		marginTop: 6,
		fontFamily: fonts.ui,
	},
	address: {
		fontSize: 15,
		color: explore.ink2,
		marginTop: 3,
		fontFamily: fonts.ui,
	},
	fit: { paddingHorizontal: 12, paddingTop: 12 },
	costNote: {
		...textStyles.note,
		fontSize: 13,
		lineHeight: 18,
		color: colors.ink2,
		marginTop: 8,
	},
	fmls: { paddingHorizontal: 18, paddingTop: 22, gap: 8 },
	fmlsTag: { marginTop: 8 },
	moreList: { paddingHorizontal: 20, paddingTop: 4 },
	moreRow: {
		minHeight: 54,
		justifyContent: "center",
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
	},
	moreLabel: { ...textStyles.body, color: colors.ink },
});
