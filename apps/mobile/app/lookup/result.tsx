/**
 * `/lookup/result?q=…&from=agent|search` — which community a home is in
 * (phase977; `/demos/address-lookup-v2` screens 5–7). Opened from Look up a
 * home on the Agent tab, and from the address row a typed search shows
 * (owner: 「buyer 搜索房子地址要有支持」).
 *
 *   · In a filmed community: its tour, name and figures; the home itself
 *     when it is an Active FMLS home there (price and rooms as the feed
 *     carries them, nothing said about it). An agent sends the community to
 *     a client (`SendToClient`); anyone may open its page.
 *   · In a community without a film, or in none: 「没片子就用附近的替代 然后给
 *     request/spotlight选项和搜不到一致」 — the filmed communities nearest the
 *     home stand in (the city's film first when it is in none), then the
 *     empty search's own two buttons, with the place already known.
 */
import { fmlsNumberLabel } from "@percho/shared/fmls";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
	ActivityIndicator,
	Image,
	Pressable,
	ScrollView,
	StyleSheet,
	View,
	useWindowDimensions,
} from "react-native";
import { FmlsDisclosure } from "../../components/FmlsDisclosure";
import { PlaceRow } from "../../components/PlaceRow";
import { Text } from "../../components/Text";
import { SpotlightPlayer } from "../../components/agent/SpotlightPlayer";
import { HouseForSale } from "../../components/lookup/HouseForSale";
import { SendToClient } from "../../components/lookup/SendToClient";
import { PageBar } from "../../components/page-bar/PageBar";
import { EmptySearchActions } from "../../components/search/EmptySearchActions";
import { useHomesOn } from "../../hooks/use-test-homes";
import type { PickTile } from "../../lib/agent/api";
import { figuresLine } from "../../lib/agent/picks";
import { LOOKUP } from "../../lib/agent/words";
import { type LookupResult, fetchLookup } from "../../lib/lookup/api";
import {
	isInWords,
	lookupView,
	sendMessage,
	tileLines,
} from "../../lib/lookup/result";
import { homeLines } from "../../lib/place/lines";
import { useAgentStore } from "../../state/agent";
import { useAuthStore } from "../../state/auth";
import { useLookupsStore } from "../../state/lookups";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/** A home's page in the app, when it has one. */
function openHome(id: string | undefined) {
	if (id) router.push({ pathname: "/listing/[id]", params: { id } });
}

/** A place's own page: a city's or a community's. */
function openPlace(t: PickTile) {
	router.push(
		t.kind === "city"
			? { pathname: "/city/[slug]", params: { slug: t.slug } }
			: { pathname: "/community/[slug]", params: { slug: t.slug } },
	);
}

export default function LookupResultScreen() {
	const { q = "", from } = useLocalSearchParams<{
		q?: string;
		from?: string;
	}>();
	const source = from === "agent" ? "agent" : "search";
	const { width } = useWindowDimensions();
	const session = useAuthStore((s) => s.session);
	const agentFor = useAgentStore((s) => s.userId);
	const agent = useAgentStore((s) => s.agent);
	const isAgent = !!session && agentFor === session.user.id && !!agent;
	const addRecent = useLookupsStore((s) => s.add);
	const homesOn = useHomesOn();

	const [result, setResult] = useState<LookupResult | null>(null);
	const [failed, setFailed] = useState(false);
	const [attempt, setAttempt] = useState(0);
	const [requested, setRequested] = useState(false);
	const [sending, setSending] = useState<PickTile | null>(null);

	// biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` is the retry trigger, read nowhere else
	useEffect(() => {
		let live = true;
		setFailed(false);
		if (homesOn === undefined) return;
		void fetchLookup(q, source, true, homesOn).then((r) => {
			if (!live) return;
			if (!r) return setFailed(true);
			setResult(r);
			if (r.address && session && source === "agent") {
				const where = r.community?.name ?? "No community";
				addRecent(session.user.id, {
					q,
					line: r.address.line,
					where: `${where} · ${r.address.place}`,
					filmed: !!r.community?.filmed,
					cover: r.card?.cover ?? null,
				});
			}
		});
		return () => {
			live = false;
		};
	}, [q, source, attempt, homesOn]);

	const filmHeight = Math.round((width - 40) * 0.75);

	if (!result) {
		return (
			<View style={styles.screen}>
				<PageBar onBack={() => router.back()} />
				<View style={styles.center}>
					{failed ? (
						<>
							<Text style={styles.muted}>Couldn’t look that up.</Text>
							<Pressable onPress={() => setAttempt((n) => n + 1)} hitSlop={10}>
								<Text style={styles.link}>Try again</Text>
							</Pressable>
						</>
					) : (
						<ActivityIndicator color={colors.ink2} />
					)}
				</View>
			</View>
		);
	}

	const view = lookupView(result);
	const send = (t: PickTile) => setSending(t);

	/** A place drawn large: its tour, or its picture when it has none. */
	const big = (t: PickTile & { miles?: number }) => (
		<View>
			{t.film ? (
				<SpotlightPlayer
					url={t.film.url}
					poster={t.film.poster || t.cover}
					height={filmHeight}
				/>
			) : (
				<Image
					source={{ uri: t.cover }}
					style={[styles.cover, { height: filmHeight }]}
				/>
			)}
			<View style={styles.nameRow}>
				<Pressable style={styles.nameText} onPress={() => openPlace(t)}>
					<Text style={styles.name}>{t.name}</Text>
					<Text style={styles.muted}>{tileLines(t).where}</Text>
				</Pressable>
				{isAgent && view.kind === "standIn" ? (
					<SendPill onPress={() => send(t)} />
				) : null}
			</View>
			<Text style={styles.figures}>{figuresLine(t.price, t.facts)}</Text>
		</View>
	);

	return (
		<View style={styles.screen}>
			<PageBar onBack={() => router.back()} />
			<ScrollView contentContainerStyle={styles.body}>
				<View style={styles.pad}>
					{result.address ? (
						<Text style={styles.address}>
							{result.address.line} · {result.address.place}
						</Text>
					) : null}
					<Text style={styles.isIn}>
						{view.kind === "missing"
							? "Couldn’t find that address"
							: isInWords(result)}
					</Text>
				</View>

				{view.kind === "missing" ? (
					<View style={styles.pad}>
						<Text style={styles.muted}>
							Check the link, or type the street address with its city.
						</Text>
					</View>
				) : null}

				{view.kind === "filmed" ? (
					<View style={styles.pad}>
						{big(view.card)}
						{result.homesHere > 0 ? (
							<Text style={styles.muted}>
								{result.homesHere === 1
									? "1 home"
									: `${result.homesHere} homes`}{" "}
								for sale in {view.card.name}
							</Text>
						) : null}
						{/* Send and Explore side by side (phase993; owner: 「先展示community
						    两个button左右放置send 和explore 下方再放房子本身 已社区为主房子为辅」). */}
						<View style={styles.pair}>
							{isAgent ? (
								<Pressable
									style={[styles.primary, styles.half]}
									onPress={() => send(view.card)}
									accessibilityRole="button"
								>
									<Text style={styles.primaryTxt}>{LOOKUP.send}</Text>
								</Pressable>
							) : null}
							<Pressable
								style={[isAgent ? styles.outline : styles.primary, styles.half]}
								onPress={() => openPlace(view.card)}
								accessibilityRole="button"
							>
								<Text
									style={isAgent ? styles.outlineTxt : styles.primaryTxt}
									numberOfLines={1}
								>
									Explore {isAgent ? "" : `${view.card.name} `}›
								</Text>
							</Pressable>
						</View>
					</View>
				) : null}

				{view.kind === "standIn" ? (
					<>
						<View style={styles.pad}>
							<Text style={styles.muted}>
								{view.name
									? `No tour of ${view.name} yet. ${LOOKUP.nearby}`
									: LOOKUP.nearby}
							</Text>
							{view.lead ? big(view.lead) : null}
							{view.rest.map((t, i) => (
								<PlaceRow
									key={t.id}
									rule={i > 0}
									imageUrl={t.cover}
									lines={tileLines(t)}
									{...(isAgent
										? { right: <SendPill onPress={() => send(t)} /> }
										: {})}
									onPress={() => openPlace(t)}
								/>
							))}
						</View>
						<EmptySearchActions
							query={view.name ?? result.address?.line ?? q}
							placeKind="community"
							{...(view.name ? { placeName: view.name } : {})}
							{...(result.community
								? { placeCommunityId: result.community.id }
								: {})}
							candidates={[]}
							picked={null}
							onPick={() => {}}
							onPlacePin={() => {}}
							requested={requested}
							onRequested={() => setRequested(true)}
							side
							known={
								result.community
									? { communityId: result.community.id }
									: {
											pin: {
												lat: result.address?.lat ?? 0,
												lng: result.address?.lng ?? 0,
											},
										}
							}
						/>
					</>
				) : null}

				{/* The house itself, under its community (phase993: 「已社区为主房子
				    为辅」) — from the FMLS feed when it is for sale (phase981), or
				    the filmed home's row when the feed did not answer. */}
				{result.forSale ? (
					<>
						<Text style={[styles.head, styles.pad]}>This home</Text>
						<HouseForSale
							home={result.forSale}
							{...(result.home
								? { onOpen: () => openHome(result.home?.id) }
								: {})}
						/>
					</>
				) : result.home ? (
					<View style={styles.pad}>
						<Text style={styles.head}>This home</Text>
						<PlaceRow
							{...(result.home.photo ? { imageUrl: result.home.photo } : {})}
							lines={homeLines({
								address: result.home.address ?? result.address?.line ?? "",
								city: result.address?.place ?? "",
								...(result.home.price ? { price: result.home.price } : {}),
								...(result.home.beds ? { beds: result.home.beds } : {}),
								...(result.home.baths ? { baths: result.home.baths } : {}),
								...(result.home.sqft ? { sqft: result.home.sqft } : {}),
							})}
							{...(fmlsNumberLabel(result.home.mls)
								? { foot: fmlsNumberLabel(result.home.mls) }
								: {})}
							onPress={() => openHome(result.home?.id)}
						/>
						<FmlsDisclosure variant="results" />
					</View>
				) : null}
			</ScrollView>
			{sending && session ? (
				<SendToClient
					visible
					place={sending}
					message={sendMessage(result, sending)}
					userId={session.user.id}
					onClose={() => setSending(null)}
				/>
			) : null}
		</View>
	);
}

function SendPill({ onPress }: { onPress: () => void }) {
	return (
		<Pressable
			style={styles.pill}
			onPress={onPress}
			hitSlop={6}
			accessibilityRole="button"
		>
			<Text style={styles.pillTxt}>＋ Send</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10 },
	body: { paddingBottom: 48 },
	pad: { paddingHorizontal: 20 },
	address: { ...textStyles.footnote, color: colors.ink2, marginTop: 4 },
	isIn: {
		...textStyles.title1,
		color: colors.ink,
		marginTop: 2,
		marginBottom: 12,
	},
	cover: {
		width: "100%",
		borderRadius: radii.tile,
		backgroundColor: colors.surface2,
	},
	nameRow: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		marginTop: 10,
	},
	nameText: { flex: 1 },
	name: { ...textStyles.headline, color: colors.ink },
	figures: {
		...textStyles.footnote,
		color: colors.ink,
		marginTop: 4,
		marginBottom: 8,
	},
	muted: { ...textStyles.footnote, color: colors.ink2, marginBottom: 8 },
	primary: {
		marginTop: 14,
		backgroundColor: colors.cta,
		borderRadius: radii.btn,
		minHeight: 50,
		alignItems: "center",
		justifyContent: "center",
	},
	primaryTxt: { ...textStyles.headline, color: "#FFFFFF" },
	pair: { flexDirection: "row", gap: 10, marginTop: 14 },
	half: { flex: 1, marginTop: 0, paddingHorizontal: 8 },
	outline: {
		borderWidth: 1.5,
		borderColor: colors.cta,
		borderRadius: radii.btn,
		minHeight: 50,
		alignItems: "center",
		justifyContent: "center",
	},
	outlineTxt: { ...textStyles.headline, color: colors.cta },
	head: {
		...textStyles.sectionHead,
		color: colors.ink,
		marginTop: 28,
		marginBottom: 10,
	},
	link: { ...textStyles.body, fontWeight: "600", color: colors.cta },
	pill: {
		borderWidth: 1.5,
		borderColor: colors.cta,
		borderRadius: radii.pill,
		paddingHorizontal: 10,
		paddingVertical: 4,
	},
	pillTxt: { ...textStyles.footnote, fontWeight: "600", color: colors.cta },
});
