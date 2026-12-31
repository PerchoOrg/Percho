/**
 * The home's page — `/listing/[id]` (phase119; rebuilt in phase543).
 *
 * Owner, 2026-12-02, with Zillow and Redfin beside it: 「home explore页面也很
 * 零散 还没有改成照片」, 「详情页房子的信息也太少了 你看看fmls传回来的data里有什么
 * 可以显示的」. Off `/demos/home-design-v5` (「做！」), top to bottom:
 *
 *   HomeTitleBar   back · save · more
 *   PhotoHero      every photo whole, by hand; the next two and "all photos"
 *   Head           price and its last cut, beds · baths · sqft, address, its
 *                  community (phase1609; it was the bar's title), the
 *                  FMLS number and update date, the feed card's highlights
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
 *   ActionDock     Request a tour
 *
 * Every card can be independently absent — absence over placeholder, always.
 * A listing with no FMLS facts (`detail.home`) keeps the head, remarks, cost
 * and the nearest-schools block it always had.
 *
 * phase1083 (owner, 2026-12-20, 「全部按照推荐的做」 on
 * `/demos/app-subtraction-v1`) took what the page said twice: the dock's ✕ and
 * save (the title bar has Back and save), "How it fits you" (it needed three
 * saved homes, and the feed no longer deals homes) and the three census
 * figures in "Living in …". The two sentences under Monthly cost were on that
 * list as a repeat of its rows and are still here: they are the listing's
 * own tax bill and year and what the association covers, which no row says.
 *
 * Left out, their components still in the repo: the film slide and the
 * cover-cropped carousel (`MediaCarousel`), the rent-out block (`RoiBlock`),
 * the saved-homes rail (`CompareRail`), the six-fact grid (`FactsBlock`), the
 * collapsed bar with its tabs (`CollapsedAppBar`) and the placement-fee
 * paragraph.
 */
import { fmlsNumberLabel } from "@percho/shared/fmls";
import type { InsightTheme } from "@percho/shared/insights";
import {
	Redirect,
	router,
	useFocusEffect,
	useLocalSearchParams,
} from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
	Pressable,
	ScrollView,
	Share,
	StyleSheet,
	View,
	useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BottomSheet } from "../../components/BottomSheet";
import { DirectionsDisc } from "../../components/DirectionsDisc";
import { FmlsDisclosure } from "../../components/FmlsDisclosure";
import { FmlsListingTag } from "../../components/FmlsListingTag";
import { Text } from "../../components/Text";
import { ActionDock } from "../../components/listing/explore/ActionDock";
import { CostBlock } from "../../components/listing/explore/CostBlock";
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
import { directionsLabel, openDirections } from "../../lib/directions";
import { assumptionLine, buildCost } from "../../lib/listing/cost";
import { useListingDetail } from "../../lib/listing/detail-dto";
import {
	buildDockActionEvent,
	buildExploreOpenEvent,
	buildInsightFocusEvent,
	buildInsightSourceTapEvent,
	buildInsightVerifyTapEvent,
	buildMediaSwipeEvent,
	buildPhotoFullscreenEvent,
} from "../../lib/listing/explore-events";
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
import { LISTINGS_IN_APP } from "../../lib/listings-in-app";
import { openLink } from "../../lib/open-link";
import { openPlace } from "../../lib/place/open-card";
import { useAuthStore } from "../../state/auth";
import { useEventQueue } from "../../state/event-queue";
import { useFunnelStore } from "../../state/funnel";
import { useInsightAffinity } from "../../state/insight-affinity";
import { useSavedStore } from "../../state/saved";
import { colors, explore, fonts } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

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
	// `community` is the name the feed card already showed, so its line does
	// not wait for the community's own fetch.
	const params = useLocalSearchParams<{ id?: string; community?: string }>();
	const insets = useSafeAreaInsets();
	const { width } = useWindowDimensions();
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

	// ——— overlays ———
	const [viewerIndex, setViewerIndex] = useState<number | null>(null);
	const [moreOpen, setMoreOpen] = useState(false);
	const [tourOpen, setTourOpen] = useState(false);
	// "Request a tour" while signed out goes to sign in first; back on this
	// page signed in, the sheet opens by itself — it had to be tapped again
	// (phase1191). On focus, not on the session: the sheet is a Modal, and
	// the sign-in page is still leaving when the session arrives.
	const tourAfterSignIn = useRef(false);
	useFocusEffect(
		useCallback(() => {
			if (!tourAfterSignIn.current) return;
			tourAfterSignIn.current = false;
			if (useAuthStore.getState().session) setTourOpen(true);
		}, []),
	);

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
	const address = `${detail.address}, ${cityLine}${detail.zip ? ` ${detail.zip}` : ""}`;
	const driveTo = {
		name: detail.address,
		...(detail.visit ?? { address }),
	};

	return (
		<View style={styles.screen}>
			<HomeTitleBar
				saved={saved}
				topInset={insets.top}
				onBack={() => router.back()}
				onToggleSave={() => toggleSaved(detail.id, "listing")}
				onMore={() => setMoreOpen(true)}
			/>
			<ScrollView
				contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}
				showsVerticalScrollIndicator={false}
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
					{/* The whole line is the button (phase1605). */}
					<Pressable
						style={({ pressed }) => [
							styles.addressRow,
							pressed && styles.pressed,
						]}
						onPress={() => openDirections(driveTo)}
						hitSlop={8}
						accessibilityRole="button"
						accessibilityLabel={directionsLabel(driveTo)}
					>
						<Text style={styles.address}>{address}</Text>
						<DirectionsDisc on="page" />
					</Pressable>
					{/* The way up, and where the home is for a buyer who came from
					    Search, Saved or a message (phase1609). The line is kept
					    until its name is here, so nothing under it moves. */}
					{!!detail.communityId && (
						<Pressable
							style={({ pressed }) => [
								styles.community,
								pressed && styles.pressed,
							]}
							disabled={!community}
							onPress={() =>
								community &&
								void openPlace([], `/community/${community.slug}`, "feed")
							}
							hitSlop={{ top: 6, bottom: 6, left: 18, right: 18 }}
							accessibilityRole="button"
							accessibilityLabel={communityName}
						>
							<Text style={styles.communityName} numberOfLines={1}>
								{communityName ? `${communityName} ›` : " "}
							</Text>
						</Pressable>
					)}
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
						{/* What the listing itself says: the tax bill and its year,
						    what the association covers, its one-time fee. The rows
						    above are estimates and say none of it (phase1083: taken
						    out as a repeat, put back the same day — it is not one). */}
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
					onOpen={(slug) => void openPlace([], `/community/${slug}`, "feed")}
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
				bottomInset={insets.bottom}
				onTour={() => {
					enqueue(buildDockActionEvent(ctx(), { action: "tour" }));
					// Same gate as saving: a tour request is contact, and the
					// sheet prefills from the account.
					if (!useAuthStore.getState().session) {
						tourAfterSignIn.current = true;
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
									void openPlace([], `/community/${community.slug}`, "feed");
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
	addressRow: {
		marginTop: 3,
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
	},
	pressed: { opacity: 0.6 },
	address: {
		flexShrink: 1,
		fontSize: 15,
		color: explore.ink2,
		fontFamily: fonts.ui,
	},
	community: { alignSelf: "flex-start", marginTop: 5 },
	communityName: {
		fontSize: 15,
		fontWeight: "600",
		color: colors.accent,
		fontFamily: fonts.ui,
	},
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
