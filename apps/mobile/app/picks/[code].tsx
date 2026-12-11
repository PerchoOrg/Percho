import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
	ActivityIndicator,
	Image,
	Linking,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View,
	useWindowDimensions,
} from "react-native";
/**
 * An agent's Community Picks, read and answered in the app by the buyer they
 * were sent to (phase919; owner: 「作为buyer from your agent picks 要in app
 * 查看 不要跳转到网页最好」). Opened from the You tab's FROM YOUR AGENT.
 *
 * What the web page `/p/<code>` shows, drawn natively: the agent's card, the
 * letter, then each place — its tour playing in place, the agent's line, its
 * three figures, the homes in budget (a community's), and a heart / a pass / a
 * note that reach the agent as the page's do. "Explore this neighborhood"
 * (or city) opens the place's own page in the app, with its highlights, map
 * and tools. The list is marked opened when the screen loads.
 *
 * Signed in, an answer here is also the app's own (phase921; owner: 「如果用户
 * 已经注册了 在picks里的喜欢与否应该直接反映在app里」): a heart likes and saves
 * the place, a pass hides it, as a card's buttons do (`state/verdict.ts`); and
 * the answers given on the web page before are taken in when the list opens.
 *
 * A card runs as the web page's does since phase926 (phase947): name, the
 * agent's line, the three figures as tiles, "N homes for sale in your budget"
 * (with how many are new, phase951) as a full-width button, the answers, then "Explore this neighborhood" at
 * the foot — the app's own page standing for the web's Highlights / Map / Tools.
 */
import { FmlsListingTag } from "../../components/FmlsListingTag";
import { SpotlightPlayer } from "../../components/agent/SpotlightPlayer";
import { PageBar, PageTitle } from "../../components/page-bar/PageBar";
import {
	COLLAPSE_SCROLL_THROTTLE,
	usePageCollapse,
} from "../../hooks/use-page-collapse";
import {
	dollars,
	figureParts,
	homeSpecs,
	homesButtonLabel,
	initials,
} from "../../lib/agent/picks";
import type { RecentPlace } from "../../lib/feed/recent";
import { askForPush } from "../../lib/push/device";
import {
	type BuyerPickPage,
	type BuyerPickPlace,
	answerPick,
	claimPick,
	getPickPage,
} from "../../lib/you/agent-picks";
import { useAuthStore } from "../../state/auth";
import { useFeedSession } from "../../state/feed-session";
import { useSavedStore } from "../../state/saved";
import { clearLike, toggleDislike, toggleLike } from "../../state/verdict";
import { colors, radii, redline } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

type Open = Extract<BuyerPickPage, { closed: false }>;
type Agent = Open["agent"];

/** A place as the app's hearts and Saved keep it: a city is an area. */
const asPlace = (p: BuyerPickPlace): RecentPlace => ({
	id: p.id,
	kind: p.kind === "city" ? "area" : "community",
	title: p.name,
	subtitle: p.place,
	...(p.cover ? { thumbUrl: p.cover } : {}),
});

/** Make the app's own verdict on a place match the one given on the list. */
function matchApp(place: BuyerPickPlace, verdict: "like" | "pass" | null) {
	const id = place.id;
	const liked = useSavedStore.getState().isSaved(id);
	const hidden = useFeedSession.getState().hiddenIds.includes(id);
	if (verdict === "like" && !liked) toggleLike(asPlace(place));
	else if (verdict === "pass" && !hidden) toggleDislike(asPlace(place));
	else if (verdict === null) {
		if (liked) clearLike(id, place.kind === "city" ? "area" : "community");
		if (hidden) useFeedSession.getState().bringBack(id);
	}
}

export default function BuyerPicksScreen() {
	const { code } = useLocalSearchParams<{ code: string }>();
	const [page, setPage] = useState<BuyerPickPage | null>(null);
	const [failed, setFailed] = useState(false);
	const { collapsed, onScroll, onTitleLayout } = usePageCollapse();
	const signedIn = useAuthStore((s) => s.session !== null);

	// Opened signed in — from the link (phase931) or after signing in here — the
	// list is the buyer's, under FROM YOUR AGENT.
	useEffect(() => {
		if (code && signedIn) void claimPick(code);
	}, [code, signedIn]);

	useEffect(() => {
		if (!code) return;
		void getPickPage(code).then((r) => {
			if (!r.ok) {
				setFailed(true);
				return;
			}
			setPage(r.data.page);
			if (r.data.page.closed) return;
			void answerPick(code, "seen", {});
			// What they answered on the web page, taken into the app.
			if (useAuthStore.getState().session) {
				for (const p of r.data.page.places) {
					if (p.reaction.verdict) matchApp(p, p.reaction.verdict);
				}
				// A new home in budget here comes to the phone first (phase945).
				void askForPush();
			}
		});
	}, [code]);

	const open = page && !page.closed ? page : null;
	return (
		<View style={styles.screen}>
			<PageBar
				onBack={() => router.back()}
				title={open?.agent.name ?? ""}
				collapsed={collapsed}
			/>
			{!page ? (
				<View style={styles.center}>
					{failed ? (
						<Text style={styles.sub}>Couldn’t open these picks.</Text>
					) : (
						<ActivityIndicator color={colors.ink3} />
					)}
				</View>
			) : page.closed ? (
				<View style={styles.center}>
					<Text style={styles.sub}>
						This list was closed by {page.agentName}.
					</Text>
				</View>
			) : (
				<ScrollView
					contentContainerStyle={styles.body}
					onScroll={onScroll}
					scrollEventThrottle={COLLAPSE_SCROLL_THROTTLE}
				>
					<AgentRow agent={page.agent} />
					<PageTitle flush onLayout={onTitleLayout}>
						{page.title}
					</PageTitle>
					{page.note ? <Text style={styles.note}>{page.note}</Text> : null}
					{page.criteria.length > 0 ? (
						<Text style={styles.criteria}>{page.criteria.join(" · ")}</Text>
					) : null}
					{page.places.map((p) => (
						<PlaceCard
							key={p.id}
							code={page.code}
							place={p}
							agent={page.agent}
						/>
					))}
					{/* The communities side by side, as the web page offers (phase933). */}
					{page.places.filter((p) => p.kind !== "city").length >= 2 ? (
						<Pressable
							style={styles.compare}
							onPress={() =>
								router.push({
									pathname: "/compare-communities",
									params: {
										ids: page.places
											.filter((p) => p.kind !== "city")
											.map((p) => p.id)
											.join(","),
									},
								})
							}
							accessibilityRole="button"
						>
							<Text style={styles.compareTxt}>Compare them side by side ›</Text>
						</Pressable>
					) : null}
				</ScrollView>
			)}
		</View>
	);
}

function Face({ agent, size }: { agent: Agent; size: number }) {
	const round = { width: size, height: size, borderRadius: size / 2 };
	return agent.photoUrl ? (
		<Image source={{ uri: agent.photoUrl }} style={[styles.face, round]} />
	) : (
		<View style={[styles.face, styles.faceEmpty, round]}>
			<Text style={[styles.faceTxt, { fontSize: Math.round(size * 0.36) }]}>
				{initials(agent.name)}
			</Text>
		</View>
	);
}

/** Who sent it, with the way to reach them. */
function AgentRow({ agent }: { agent: Agent }) {
	const reach: { label: string; url: string }[] = agent.phone
		? [
				{ label: "Text", url: `sms:${agent.phone}` },
				{ label: "Call", url: `tel:${agent.phone}` },
			]
		: agent.email
			? [{ label: "Email", url: `mailto:${agent.email}` }]
			: [];
	return (
		<View style={styles.agent}>
			<Face agent={agent} size={44} />
			<View style={styles.agentText}>
				<Text style={styles.agentName} numberOfLines={1}>
					{agent.name}
				</Text>
				{agent.brokerage ? (
					<Text style={styles.sub} numberOfLines={1}>
						{agent.brokerage}
					</Text>
				) : null}
			</View>
			{reach.map((r) => (
				<Pressable
					key={r.label}
					style={styles.pill}
					onPress={() => void Linking.openURL(r.url).catch(() => {})}
					accessibilityRole="button"
				>
					<Text style={styles.pillTxt}>{r.label}</Text>
				</Pressable>
			))}
		</View>
	);
}

function PlaceCard({
	code,
	place,
	agent,
}: {
	code: string;
	place: BuyerPickPlace;
	agent: Agent;
}) {
	const { width } = useWindowDimensions();
	const [verdict, setVerdict] = useState(place.reaction.verdict);
	const [note, setNote] = useState(place.reaction.note ?? "");
	const [saved, setSaved] = useState(place.reaction.note ?? "");
	const [writing, setWriting] = useState(false);
	const [homesOpen, setHomesOpen] = useState(false);
	const city = place.kind === "city";
	const homes = place.homesInBudget;
	const outside = place.homesAll - homes.length;
	const freshCount = homes.filter((h) => h.isNew).length;
	// The films are cut tall; the card shows them tall, not past most of a screen.
	const filmHeight = Math.min(Math.round((width - 40) * 1.46), 520);

	const choose = (v: "like" | "pass") => {
		const next = verdict === v ? null : v;
		setVerdict(next);
		void answerPick(code, "react", { communityId: place.id, verdict: next });
		if (useAuthStore.getState().session) matchApp(place, next);
	};
	const saveNote = () => {
		const text = note.trim();
		setSaved(text);
		setWriting(false);
		void answerPick(code, "react", {
			communityId: place.id,
			note: text || null,
		});
	};

	return (
		<View style={styles.card}>
			{place.film ? (
				<SpotlightPlayer
					url={place.film.url}
					poster={place.film.poster || place.cover}
					height={filmHeight}
					onStart={() =>
						void answerPick(code, "seen", {
							communityId: place.id,
							watched: true,
						})
					}
				/>
			) : (
				<Image
					source={{ uri: place.cover }}
					style={[styles.cover, { height: Math.round((width - 40) * 0.75) }]}
				/>
			)}
			{/* New homes here since the agent last sent (phase951; owner: 「右上角
			    标记一个new」); the button below says how many. */}
			{freshCount > 0 ? (
				<View style={styles.newBadge} pointerEvents="none">
					<Text style={styles.newBadgeTxt}>NEW</Text>
				</View>
			) : null}
			<View style={styles.cardBody}>
				<Text style={styles.name}>{place.name}</Text>
				<Text style={styles.sub}>{place.place}</Text>
				{place.reason ? (
					<View style={styles.reason}>
						<Face agent={agent} size={22} />
						<Text style={styles.reasonTxt}>“{place.reason}”</Text>
					</View>
				) : null}
				<View style={styles.figures}>
					{place.price ? <Figure value={place.price} label="asking" /> : null}
					{place.facts.slice(0, 2).map((f) => (
						<Figure key={f} {...figureParts(f)} />
					))}
				</View>

				{city ? null : homes.length > 0 ? (
					<Pressable
						style={styles.homesBtn}
						onPress={() => setHomesOpen((o) => !o)}
						accessibilityRole="button"
						accessibilityState={{ expanded: homesOpen }}
					>
						<Text
							style={styles.homesTxt}
							numberOfLines={1}
							adjustsFontSizeToFit
							minimumFontScale={0.8}
						>
							{homesButtonLabel(homes.length, freshCount)}{" "}
							{homesOpen ? "▾" : "›"}
						</Text>
					</Pressable>
				) : (
					<Text style={styles.homesNone}>
						No homes for sale in your budget right now
					</Text>
				)}
				{homesOpen
					? homes.map((h) => (
							<Pressable
								key={h.id}
								style={styles.home}
								onPress={() => {
									void answerPick(code, "seen", {
										communityId: place.id,
										homeId: h.id,
									});
									router.push({
										pathname: "/listing/[id]",
										params: { id: h.id },
									});
								}}
								accessibilityRole="button"
							>
								{h.photo ? (
									<Image source={{ uri: h.photo }} style={styles.homePhoto} />
								) : (
									<View style={styles.homePhoto} />
								)}
								<View style={styles.homeText}>
									<Text style={styles.homePrice}>
										{dollars(h.price)}
										{h.isNew ? <Text style={styles.newTag}> NEW</Text> : null}
									</Text>
									<Text style={styles.sub} numberOfLines={1}>
										{homeSpecs(h)}
									</Text>
									{h.address ? (
										<Text style={styles.sub} numberOfLines={1}>
											{h.address}
										</Text>
									) : null}
									{h.office ? (
										<Text style={styles.office} numberOfLines={1}>
											{h.office}
										</Text>
									) : null}
									<FmlsListingTag
										mlsNumber={h.mls}
										updatedAt={h.updatedAt}
										tone="light"
									/>
								</View>
							</Pressable>
						))
					: null}
				{homesOpen && outside > 0 ? (
					<Text style={styles.homesNone}>
						{outside} more for sale here outside your budget
					</Text>
				) : null}

				<View style={styles.choices}>
					<Choice
						label="Like"
						glyph={verdict === "like" ? "♥" : "♡"}
						tone="like"
						on={verdict === "like"}
						onPress={() => choose("like")}
					/>
					<Choice
						label="Not for us"
						glyph="✕"
						tone="pass"
						on={verdict === "pass"}
						onPress={() => choose("pass")}
					/>
					<Choice
						label={saved ? "Edit note" : "Note"}
						glyph="✎"
						tone="note"
						on={writing || Boolean(saved)}
						onPress={() => setWriting((w) => !w)}
					/>
				</View>
				{writing ? (
					<View style={styles.noteBox}>
						<TextInput
							style={styles.noteInput}
							value={note}
							onChangeText={setNote}
							placeholder={`A note for ${agent.name.split(" ")[0] ?? agent.name}`}
							placeholderTextColor={colors.ink3}
							multiline
							maxLength={1000}
							autoFocus
						/>
						<Pressable
							style={styles.noteSave}
							onPress={saveNote}
							accessibilityRole="button"
						>
							<Text style={styles.noteSaveTxt}>Save note</Text>
						</Pressable>
					</View>
				) : saved ? (
					<Text style={styles.savedNote}>“{saved}”</Text>
				) : null}

				{/* Its own page in the app: the film's places, the map, the tools — the
				    web card's Highlights / Map / Tools, at the foot as there. */}
				<Pressable
					style={styles.explore}
					onPress={() =>
						router.push(
							city
								? { pathname: "/city/[slug]", params: { slug: place.slug } }
								: {
										pathname: "/community/[slug]",
										params: { slug: place.slug },
									},
						)
					}
					accessibilityRole="button"
				>
					<Text style={styles.exploreTxt}>
						{city ? "Explore this city ›" : "Explore this neighborhood ›"}
					</Text>
				</Pressable>
			</View>
		</View>
	);
}

function Figure({ value, label }: { value: string; label: string }) {
	return (
		<View style={styles.figure}>
			<Text
				style={styles.figureValue}
				numberOfLines={1}
				adjustsFontSizeToFit
				minimumFontScale={0.7}
			>
				{value}
			</Text>
			<Text style={styles.figureLabel} numberOfLines={1}>
				{label}
			</Text>
		</View>
	);
}

function Choice({
	label,
	glyph,
	tone,
	on,
	onPress,
}: {
	label: string;
	glyph: string;
	tone: "like" | "pass" | "note";
	on: boolean;
	onPress: () => void;
}) {
	return (
		<Pressable
			style={[
				styles.choice,
				on &&
					(tone === "like"
						? styles.choiceLike
						: tone === "pass"
							? styles.choicePass
							: styles.choiceNote),
			]}
			onPress={onPress}
			accessibilityRole="button"
			accessibilityState={{ selected: on }}
		>
			{/* The heart is red chosen or not, as on the page (phase914). */}
			<Text
				style={[
					styles.choiceGlyph,
					tone === "like" && styles.heart,
					on && tone === "note" && styles.noteOn,
				]}
			>
				{glyph}
			</Text>
			<Text
				style={[
					styles.choiceTxt,
					on && tone === "like" && styles.heart,
					on && tone === "note" && styles.noteOn,
				]}
			>
				{label}
			</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	center: { flex: 1, alignItems: "center", justifyContent: "center" },
	body: { paddingHorizontal: 20, paddingBottom: 48 },
	sub: { ...textStyles.footnote, color: colors.ink2 },
	agent: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		marginTop: 4,
		marginBottom: 10,
	},
	agentText: { flex: 1, minWidth: 0 },
	agentName: { ...textStyles.headline, color: colors.ink },
	face: { backgroundColor: colors.surface2 },
	faceEmpty: { alignItems: "center", justifyContent: "center" },
	faceTxt: { fontWeight: "700", color: colors.accent },
	pill: {
		borderWidth: 1.5,
		borderColor: colors.accent,
		borderRadius: radii.pill,
		paddingHorizontal: 12,
		height: 32,
		justifyContent: "center",
	},
	pillTxt: { ...textStyles.footnote, fontWeight: "600", color: colors.accent },
	note: {
		...textStyles.body,
		color: colors.ink,
		lineHeight: 25,
		marginTop: 10,
	},
	criteria: { ...textStyles.footnote, color: colors.ink2, marginTop: 10 },
	card: {
		marginTop: 20,
		borderRadius: radii.tile + 4,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		overflow: "hidden",
		backgroundColor: colors.surface,
	},
	cover: { width: "100%", backgroundColor: colors.surface2 },
	cardBody: { padding: 14 },
	name: {
		...textStyles.title2,
		fontSize: 22,
		lineHeight: 27,
		color: colors.ink,
	},
	reason: {
		flexDirection: "row",
		alignItems: "flex-start",
		gap: 8,
		backgroundColor: colors.surface2,
		borderRadius: 10,
		padding: 10,
		marginTop: 10,
	},
	reasonTxt: { ...textStyles.footnote, color: colors.ink, flex: 1 },
	figures: { flexDirection: "row", gap: 8, marginTop: 10 },
	figure: {
		flex: 1,
		minWidth: 0,
		backgroundColor: colors.surface2,
		borderRadius: 8,
		paddingHorizontal: 10,
		paddingVertical: 6,
	},
	// 15 bold as the web's tiles, so a price range fits a third of the card.
	figureValue: {
		...textStyles.footnote,
		fontWeight: "700",
		color: colors.ink,
	},
	figureLabel: { ...textStyles.note, color: colors.ink2 },
	explore: {
		marginTop: 14,
		borderRadius: radii.btn,
		backgroundColor: colors.accent,
		paddingVertical: 12,
		alignItems: "center",
	},
	exploreTxt: { ...textStyles.headline, color: colors.onCard },
	homesBtn: {
		marginTop: 12,
		minHeight: 48,
		borderRadius: radii.btn,
		borderWidth: 1.5,
		borderColor: colors.accent,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 12,
	},
	homesTxt: { ...textStyles.headline, color: colors.accent },
	newBadge: {
		position: "absolute",
		top: 12,
		right: 12,
		backgroundColor: colors.accent,
		borderRadius: 6,
		paddingHorizontal: 8,
		paddingVertical: 3,
	},
	newBadgeTxt: {
		fontSize: 13,
		fontWeight: "800",
		letterSpacing: 0.6,
		color: colors.onCard,
	},
	homesNone: { ...textStyles.footnote, color: colors.ink2, marginTop: 12 },
	home: {
		flexDirection: "row",
		gap: 10,
		paddingVertical: 10,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
		marginTop: 8,
	},
	homePhoto: {
		width: 84,
		height: 64,
		borderRadius: 8,
		backgroundColor: colors.surface2,
	},
	homeText: { flex: 1, minWidth: 0, gap: 1 },
	homePrice: { ...textStyles.headline, color: colors.ink },
	newTag: { fontSize: 12, fontWeight: "700", color: colors.accent },
	office: { ...textStyles.caption, textTransform: "none", color: colors.ink3 },
	choices: { flexDirection: "row", gap: 8, marginTop: 14 },
	choice: {
		flex: 1,
		minHeight: 56,
		borderRadius: radii.tile,
		borderWidth: 1.5,
		borderColor: colors.border,
		alignItems: "center",
		justifyContent: "center",
		gap: 2,
	},
	choiceLike: { borderColor: redline.saved, backgroundColor: "#FDECEE" },
	choicePass: { borderColor: colors.ink, backgroundColor: colors.surface2 },
	choiceNote: { borderColor: colors.accent },
	choiceGlyph: { fontSize: 19, color: colors.ink },
	choiceTxt: { ...textStyles.footnote, fontWeight: "600", color: colors.ink },
	heart: { color: redline.saved },
	noteOn: { color: colors.accent },
	noteBox: { marginTop: 10, gap: 8 },
	noteInput: {
		...textStyles.body,
		color: colors.ink,
		backgroundColor: colors.surface2,
		borderRadius: 10,
		padding: 10,
		minHeight: 70,
	},
	noteSave: {
		alignSelf: "flex-end",
		backgroundColor: colors.accent,
		borderRadius: radii.pill,
		paddingHorizontal: 16,
		height: 36,
		justifyContent: "center",
	},
	noteSaveTxt: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.onCard,
	},
	savedNote: { ...textStyles.footnote, color: colors.ink, marginTop: 10 },
	compare: {
		marginTop: 20,
		borderRadius: radii.btn,
		borderWidth: 1.5,
		borderColor: colors.accent,
		paddingVertical: 14,
		alignItems: "center",
	},
	compareTxt: { ...textStyles.headline, color: colors.accent },
});
