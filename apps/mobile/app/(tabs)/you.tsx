/**
 * You tab (spec-v3 05 §5.3) — persona, recent, areas, preferences, account.
 *
 * ── phase276 layout (owner, 2026-09-11: "a lot of sections there and people
 *    will get confused") — eight sections became six ─────────────────────────
 *   · Persona card — always named (`lib/feed/persona.ts`), name only (owner,
 *     2026-09-12: "remove details from persona section, just high level").
 *     No "Stage X of 5": the funnel collapsed on 2026-08-15.
 *   · Recent — the verdicts as a horizontal strip. Each picture carries the
 *     card's own two controls, the thumbs-down and the heart, with the one
 *     the buyer chose lit: tap the other to choose again, tap the lit one to
 *     take the verdict back (phase416; owner, 2026-11-28: 「可以用统一的手势来
 *     重新选择」). Until then the verdict was a word on the picture and the way
 *     back a "Change my mind" link under it (phase140's undo). Under the
 *     picture is the place's name and nothing else, whole, on ONE line — it
 *     gives up size before letters (phase419; owner: 「图下面的地方有些乱 能不能
 *     一行」 — a name on two lines beside one on one, each over a city line,
 *     made the row ragged).
 *     This is also the feed's undo: a disliked card says so as it leaves and
 *     nothing on the feed offers to take it back.
 *   · YOUR AREAS is gone (phase419; owner: 「your area是啥 为啥要这个」). It
 *     was a chip per city with "% explored" — how many of its cards the buyer
 *     had swiped a verdict on — and since a swipe stopped being a verdict
 *     (phase414) the figure measured nothing. Which cities they like is the
 *     "Where" line under preferences. The Search tab still sorts its own
 *     list by the same familiarity; that is untouched.
 *   · YOUR PREFERENCES — one card, two labelled groups (redrawn phase418;
 *     owner, 2026-11-28: 「your preference重新设计一下纬度」).
 *     "What matters to you" is what the buyer TOLD us: the five every
 *     place's page is laid out by — Safety, Schools, Convenience, Potential,
 *     Cost (`@percho/shared/priorities`) — each on four steps. Until then it
 *     was four of its own (schools, cost, getting around, the community
 *     itself), which matched no page.
 *     "From the places you liked" is what their hearts have in common, as
 *     plain facts read off those places' own cards (`lib/you/liked-facts.ts`).
 *     It replaced "From your swipes" — ten lifestyle words as share bars, fed
 *     only by trade-off answers, which the build without homes never asks.
 *     Kept as separate groups on purpose: one is a statement and one an
 *     observation, and merging them would let the app quietly overrule a
 *     stated answer. "Reset preferences" is the card's last row — it lives
 *     with what it clears (owner, 2026-09-11).
 *   · Settings — the one switch that exists (sound autoplay).
 *   · Account — the email beside the heading, then "Change password" and
 *     Sign out (phase442), and nothing that is not the account. Session state from
 *     `state/auth.ts`; the actions live in `lib/auth.ts`.
 *   · MY SPOTLIGHTS (phase426) — only for an account that is an agent: their
 *     card above it (phase442), then their Neighborhood Spotlights and "New
 *     spotlight", first on the page because
 *     for an agent it is what the app is for (owner, 2026-11-28: 「全部管理
 *     操作都应该在手机上完成」). Each row is the picture, the whole name and
 *     the state (phase439). An agent's tab has no persona card. Any other
 *     signed-in account gets one row in ACCOUNT, "I'm an agent", and a buyer
 *     never sees more of it.
 *   · The policy pages, the version and account deletion are references,
 *     not settings — plain text under the last card, no heading. Deletion
 *     stays because App Review 5.1.1(v) requires it in-app.
 */
import { TECHNICAL_ENTITY_STATEMENT } from "@percho/shared/fmls";
import { PRIORITIES, WEIGHT_LABELS } from "@percho/shared/priorities";
import Constants from "expo-constants";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo } from "react";
import {
	Alert,
	Image,
	Pressable,
	ScrollView,
	StyleSheet,
	Switch,
	Text,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StateBadge } from "../../components/agent/StateBadge";
import { CardCorner } from "../../components/cards/CardCorner";
import { useFeedPool } from "../../hooks/use-feed-pool";
import { SPOTLIGHT } from "../../lib/agent/words";
import { deleteAccount, signOut } from "../../lib/auth";
import { personaName, rankedDims } from "../../lib/feed/persona";
import type { RecentEntry, RecentPlace } from "../../lib/feed/recent";
import { LISTINGS_IN_APP } from "../../lib/listings-in-app";
import { openLink } from "../../lib/open-link";
import { answeredLabels } from "../../lib/you/answered";
import { type LikedPlace, likedFacts } from "../../lib/you/liked-facts";
import { useAgentStore } from "../../state/agent";
import { useAuthStore } from "../../state/auth";
import { useFeedSession } from "../../state/feed-session";
import { useFunnelStore } from "../../state/funnel";
import { usePriorityStore } from "../../state/priorities";
import { useSavedStore } from "../../state/saved";
import { useSoundStore } from "../../state/sound";
import { clearLike, toggleDislike, toggleLike } from "../../state/verdict";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/**
 * One verdict of RECENT: the place's picture with the card's two controls on
 * it, and its name underneath.
 *
 * The lit control is the verdict the buyer gave. The rules are the card's
 * (`state/verdict.ts`): the heart is a like and a save, the thumbs-down hides
 * the place and takes a heart with it, and tapping the lit one takes the
 * verdict back — the place then leaves this strip and can be dealt again.
 *
 * Lit is read off the ROW, not off Saved or the hidden list: a like or a pass
 * swiped before phase414 saved and hid nothing, and it is still the verdict
 * this row is showing.
 *
 * The rest of the tile opens the place's page (phase496; owner: 「you里面
 * history的小区也要能点击进去」). A city is a page only once it has a film
 * (`citySlug`); without one its tile stays still.
 */
function RecentTile({ entry, href }: { entry: RecentEntry; href?: string }) {
	const bringBack = useFeedSession((s) => s.bringBack);
	const liked = entry.verdict === "right";
	const place: RecentPlace = {
		id: entry.id,
		kind: entry.kind,
		title: entry.title,
		subtitle: entry.subtitle,
		...(entry.thumbUrl ? { thumbUrl: entry.thumbUrl } : {}),
		...(entry.geoUnitId ? { geoUnitId: entry.geoUnitId } : {}),
	};
	return (
		<Pressable
			style={styles.recentCard}
			disabled={!href}
			onPress={() => {
				if (href) router.push(href as never);
			}}
			accessibilityRole={href ? "link" : undefined}
			accessibilityLabel={entry.title}
		>
			<View style={styles.recentThumb}>
				{entry.thumbUrl ? (
					<Image
						source={{ uri: entry.thumbUrl }}
						style={StyleSheet.absoluteFill}
					/>
				) : null}
				<View style={styles.recentControls}>
					<CardCorner
						inline
						hide={{
							on: !liked,
							onPress: () =>
								liked ? toggleDislike(place) : bringBack(entry.id),
						}}
						save={{
							saved: liked,
							onPress: () => {
								if (!liked) toggleLike(place);
								// Out of Saved if it is there; the like goes either way.
								else if (!clearLike(entry.id, entry.kind)) bringBack(entry.id);
							},
						}}
					/>
				</View>
			</View>
			<Text
				style={styles.recentTitle}
				numberOfLines={1}
				adjustsFontSizeToFit
				minimumFontScale={0.75}
			>
				{entry.title}
			</Text>
		</Pressable>
	);
}

/** The page a RECENT tile opens, if the place has one. */
function recentHref(
	entry: RecentEntry,
	citySlugOf: (unitId: string) => string | undefined,
): string | undefined {
	if (entry.kind === "community") return `/community/${entry.id}`;
	if (entry.kind === "listing") return `/listing/${entry.id}`;
	const slug = entry.geoUnitId ? citySlugOf(entry.geoUnitId) : undefined;
	return slug ? `/city/${slug}` : undefined;
}

export default function YouTab() {
	const insets = useSafeAreaInsets();
	const signals = useFeedSession((s) => s.signals);
	const clearSignals = useFeedSession((s) => s.clearSignals);
	const allRecent = useFeedSession((s) => s.recent);
	// Snapshots persist on the device, so an earlier build's listing swipes are
	// still in the store; the communities-only build does not show them.
	const recent = useMemo(
		() =>
			LISTINGS_IN_APP
				? allRecent
				: allRecent.filter((e) => e.kind !== "listing"),
		[allRecent],
	);

	const weights = usePriorityStore((s) => s.weights);
	const setWeight = usePriorityStore((s) => s.setWeight);

	const soundOn = useSoundStore((s) => s.soundOn);
	const toggleSound = useSoundStore((s) => s.toggle);

	const session = useAuthStore((s) => s.session);
	const agentKnown = useAgentStore((s) => s.known);
	const agentFor = useAgentStore((s) => s.userId);
	const agentOwn = agentFor !== null && agentFor === session?.user.id;
	const agent = useAgentStore((s) => s.agent);
	const spotlights = useAgentStore((s) => s.films);
	const loadAgent = useAgentStore((s) => s.load);
	const clearAgent = useAgentStore((s) => s.clear);
	// Asked each time the tab is shown: a Spotlight's state moves on the
	// server (Percho checks it, makes it live) while the app is elsewhere.
	useFocusEffect(
		useCallback(() => {
			if (session) void loadAgent(session.user.id);
			else clearAgent();
		}, [session, loadAgent, clearAgent]),
	);

	const stage = useFunnelStore((s) => s.stage);
	const { pool } = useFeedPool({
		stage,
		cities: [],
		likedCommunityIds: [],
		enabled: true,
	});

	const likes =
		signals.likedListingIds.length + signals.likedCommunityIds.length;
	const tradeoffs = signals.tradeoffCount ?? 0;
	const name = personaName(signals.dims);

	/**
	 * What the hearted places have in common. The hearts are Saved's; the
	 * figures are the ones each place's card prints, from the pool the feed
	 * reads — every filmed community and city is in its first page.
	 */
	const savedItems = useSavedStore((s) => s.items);
	const liked = useMemo(() => {
		const places: LikedPlace[] = [
			...pool.communities.map((c) => ({
				id: c.id,
				kind: "community" as const,
				city: c.city,
				...(c.glance ? { glance: c.glance } : {}),
			})),
			...pool.geoUnits.map((u) => ({
				id: `area-${u.id}`,
				kind: "area" as const,
				city: u.name,
				...(u.glance ? { glance: u.glance } : {}),
			})),
		];
		return likedFacts(
			savedItems.map((x) => x.id),
			places,
		);
	}, [savedItems, pool.communities, pool.geoUnits]);

	/** The place questions answered, as the doors chosen read (phase427). */
	const said = useMemo(
		() => answeredLabels(signals.answers),
		[signals.answers],
	);

	const confirmReset = () => {
		// §5.3: no bare reset without a recap of what it erases.
		Alert.alert(
			"Reset preferences?",
			`This clears ${likes} likes, ${tradeoffs} answered trade-offs and your area history. Everything you saved stays saved.`,
			[
				{ text: "Cancel", style: "cancel" },
				{
					text: "Reset",
					style: "destructive",
					onPress: () => clearSignals(),
				},
			],
		);
	};

	const confirmDeleteAccount = () => {
		Alert.alert(
			"Delete your account?",
			"This permanently removes your account and everything you saved. There is no undo.",
			[
				{ text: "Cancel", style: "cancel" },
				{
					text: "Delete",
					style: "destructive",
					onPress: async () => {
						const res = await deleteAccount();
						if (!res.ok && res.error) {
							Alert.alert("Couldn't delete account", res.error);
						}
					},
				},
			],
		);
	};

	return (
		<ScrollView
			style={styles.screen}
			contentContainerStyle={{
				paddingTop: insets.top + 12,
				paddingBottom: insets.bottom + 32,
				paddingHorizontal: 20,
			}}
		>
			<Text style={styles.title}>You</Text>

			{/* An agent's card, then their Spotlights — see the header. The card
			    is what buyers see under every Spotlight, so it sits above the
			    list, on its own (owner 2026-11-29: 「agent信息放到my spotlights上」). */}
			{session && agentOwn && agent ? (
				<>
					<View style={[styles.card, styles.agentCardBox]}>
					<Pressable
						style={styles.agentCard}
						onPress={() => router.push("/agent/join")}
						accessibilityRole="button"
						accessibilityLabel="Your agent card"
					>
						{agent.photoUrl ? (
							<Image source={{ uri: agent.photoUrl }} style={styles.agentPhoto} />
						) : (
							<View style={[styles.agentPhoto, styles.agentPhotoEmpty]}>
								<Text style={styles.agentInitials}>
									{agent.name
										.split(/\s+/)
										.map((w) => w[0] ?? "")
										.join("")
										.slice(0, 2)
										.toUpperCase()}
								</Text>
							</View>
						)}
						<View style={styles.rowGrow}>
							<Text style={styles.spotName} numberOfLines={1}>
								{agent.name}
							</Text>
							{agent.brokerage ? (
								<Text style={styles.rowSub} numberOfLines={1}>
									{agent.brokerage}
								</Text>
							) : null}
						</View>
						<Text style={styles.chevron}>›</Text>
					</Pressable>
					{/* The voice is the agent's, recorded once, and every Spotlight
					    narrates in it (owner 2026-11-29: 「这个每个用户只用做一次
					    而不是每个spotlight都做」). */}
					<Pressable
						style={styles.row}
						onPress={() => router.push("/agent/voice")}
						accessibilityRole="button"
					>
						<Text style={styles.rowLabel}>Personal Voice</Text>
						{/* "Ready" alone read as a status, not something to tap (owner
						    2026-11-29: 「不清楚能不能改」). */}
						<Text style={styles.voiceRecord}>
							{agent.hasVoice ? (
								<Text style={styles.voiceReady}>Ready · </Text>
							) : null}
							{agent.hasVoice ? "Re-record ›" : "Record ›"}
						</Text>
					</Pressable>
					</View>
					<Text style={styles.sectionHead}>{SPOTLIGHT.section}</Text>
					<View style={[styles.card, styles.spotCard]}>
						<Pressable
							style={[styles.row, styles.rowFirst]}
							onPress={() => router.push("/agent/new")}
							accessibilityRole="button"
						>
							<Text style={styles.newSpotlightTxt}>＋ {SPOTLIGHT.create}</Text>
						</Pressable>
						{spotlights.map((f) => (
							<Pressable
								key={f.id}
								style={styles.spot}
								onPress={() =>
									router.push({ pathname: "/agent/[id]", params: { id: f.id } })
								}
								accessibilityRole="button"
							>
								<View style={styles.spotThumb}>
									{f.coverUrl ? (
										<Image
											source={{ uri: f.coverUrl }}
											style={StyleSheet.absoluteFill}
										/>
									) : null}
								</View>
								{/* Picture, the whole name (smaller when long, never cut) and
								    the state — nothing else (owner 2026-11-29: 「就显示状态」,
								    「名字要写全 太长字可以小一点」). */}
								<View style={styles.spotText}>
									<Text
										style={[
											styles.spotName,
											f.community.name.length > 22 && styles.spotNameLong,
										]}
										numberOfLines={3}
									>
										{f.community.name}
									</Text>
									{/* Someone else's, listed for the super admin (phase475). */}
									{f.agentName ? (
										<Text style={styles.rowSub} numberOfLines={1}>
											{f.agentName}
										</Text>
									) : null}
								</View>
								<StateBadge state={f.line.state} />
								<Text style={styles.chevron}>›</Text>
							</Pressable>
						))}
					</View>
				</>
			) : null}

			{/* Persona card — a buyer's; not on an agent's You tab (owner
			    2026-11-29: 「my spotlights 里不要有percho type」). */}
			{session && agentOwn && agent ? null : (
				<View style={styles.personaCard}>
					<Text style={styles.eyebrow}>YOUR PERCHO TYPE</Text>
					<Text style={styles.personaName}>{name}</Text>
					{rankedDims(signals.dims).length === 0 && (
						<Text style={styles.line}>
							{/* A swipe says nothing since phase414; a heart does. */}
							Like a few places and Percho starts learning.
						</Text>
					)}
				</View>
			)}

			{/*
			 * RECENT — what the buyer just did, and where to choose again.
			 * Rows are SNAPSHOTS taken at swipe time (`lib/feed/recent.ts`), so
			 * the strip paints instantly and shows the price the buyer actually
			 * saw. Trade-off answers are absent by construction: §1.8 rules them
			 * out of undo, and `recentEntryFor` returns null for them.
			 */}
			{recent.length > 0 && (
				<>
					<Text style={styles.sectionHead}>RECENT</Text>
					<ScrollView
						horizontal
						showsHorizontalScrollIndicator={false}
						style={styles.strip}
						contentContainerStyle={styles.stripContent}
					>
						{recent.slice(0, RECENT_SHOWN).map((e) => (
							<RecentTile
								key={e.id}
								entry={e}
								href={recentHref(
									e,
									(unit) => pool.geoUnits.find((u) => u.id === unit)?.citySlug,
								)}
							/>
						))}
					</ScrollView>
				</>
			)}

			{/* Declared, then inferred — two groups, one card (see header). */}
			<Text style={styles.sectionHead}>YOUR PREFERENCES</Text>
			<View style={styles.card}>
				<Text style={styles.groupHead}>What matters to you</Text>
				{PRIORITIES.map((p) => (
					<View key={p.key} style={styles.prioRow}>
						<Text style={styles.prioLabel}>{p.label}</Text>
						<View style={styles.prioSteps}>
							{WEIGHT_LABELS.map((weightLabel, w) => (
								<Pressable
									// The step's own meaning is its identity — these four are
									// fixed values, not a list that can reorder.
									key={weightLabel}
									onPress={() => setWeight(p.key, w)}
									hitSlop={6}
									style={[
										styles.prioStep,
										weights[p.key] >= w && w > 0 && styles.prioStepOn,
										weights[p.key] === w && styles.prioStepHere,
									]}
									accessibilityRole="button"
									accessibilityLabel={`${p.label}: ${weightLabel}`}
								/>
							))}
						</View>
					</View>
				))}

				{/* What Percho can SEE, beside what the buyer said: the four figures
				    their hearted places share. Facts off those places' own cards —
				    never a score, and never a guess at who the buyer is. */}
				<Text style={[styles.groupHead, styles.groupHeadSplit]}>
					From the places you liked
				</Text>
				{liked.rows.length === 0 ? (
					<Text style={styles.emptyLine}>
						Like a few places and what they have in common shows up here.
					</Text>
				) : (
					<>
						{liked.rows.map((row) => (
							<View key={row.label} style={styles.factRow}>
								<Text style={styles.factLabel}>{row.label}</Text>
								<Text style={styles.factValue} numberOfLines={1}>
									{row.value}
								</Text>
							</View>
						))}
						<Text style={styles.factNote}>
							From {liked.count} {liked.count === 1 ? "place" : "places"} you
							liked.
						</Text>
					</>
				)}
				{said.length > 0 && (
					<View style={styles.factRow}>
						<Text style={styles.factLabel}>You said</Text>
						<Text style={styles.factValue} numberOfLines={2}>
							{said.join(" · ")}
						</Text>
					</View>
				)}
				{/* The reset lives with what it resets. The confirm carries the
				    scope (§5.3: no bare reset without a recap). */}
				<Pressable
					style={styles.row}
					onPress={confirmReset}
					accessibilityRole="button"
				>
					<Text style={styles.rowDanger}>Reset preferences</Text>
				</Pressable>
			</View>

			<Text style={styles.sectionHead}>SETTINGS</Text>
			<View style={styles.card}>
				<View style={[styles.row, styles.rowFirst]}>
					<Text style={styles.rowLabel}>Sound autoplay</Text>
					<Switch
						value={soundOn}
						onValueChange={toggleSound}
						trackColor={{ true: colors.pos }}
					/>
				</View>
			</View>

			{/* Account — an iOS grouped list: identity row, navigation rows with a
			    chevron, plain ink for the rest, red only on the one deletion. */}
			{/* The account's email follows the word itself, and the rows under
			    it are what can be done (owner 2026-11-29: 「account 后紧跟邮箱信息
			    然后change password后面不用加箭头」). */}
			<Text style={styles.sectionHead}>
				ACCOUNT
				{session ? (
					<Text style={styles.sectionHeadAccount}>
						{"  "}
						{session.user.email ?? "Apple ID"}
					</Text>
				) : null}
			</Text>
			<View style={styles.card}>
				{session ? (
					<>
						{/* Email accounts only. An Apple account has no password —
						    Apple IS the credential, and offering one would imply the
						    Apple button could be replaced by it. */}
						{session.user.email ? (
							<Pressable
								style={[styles.row, styles.rowFirst]}
								onPress={() => router.push("/set-password")}
								accessibilityRole="button"
							>
								<Text style={styles.rowLabel}>Change password</Text>
							</Pressable>
						) : null}
						{/* An agent's card sits above MY SPOTLIGHTS; everyone
						    else gets the one way in. */}
						{agentOwn && agentKnown && !agent ? (
							<Pressable
								style={[
									styles.row,
									!session.user.email && styles.rowFirst,
								]}
								onPress={() => router.push("/agent/join")}
								accessibilityRole="button"
							>
								<Text style={styles.rowLabel}>I’m an agent</Text>
								<Text style={styles.chevron}>›</Text>
							</Pressable>
						) : null}
						<Pressable
							style={[
								styles.row,
								!session.user.email &&
									!(agentOwn && agentKnown && !agent) &&
									styles.rowFirst,
							]}
							onPress={() => void signOut()}
							accessibilityRole="button"
						>
							<Text style={styles.rowLabel}>Sign out</Text>
						</Pressable>
					</>
				) : (
					<Pressable
						style={[styles.row, styles.rowFirst]}
						onPress={() => router.push("/auth")}
						accessibilityRole="button"
					>
						<Text style={styles.rowLabel}>Sign in</Text>
						<Text style={styles.chevron}>›</Text>
					</Pressable>
				)}
			</View>

			{/* References — the pages the store listing points at (they open in
			    the system browser, so one source), the build, and account
			    deletion: App Review 5.1.1(v) requires it in-app, the owner wants
			    it out of the way, so it is a footer link, not a red row. */}
			<View style={styles.footer}>
				<View style={styles.footerLinks}>
					{LINKS.map((l, i) => (
						<Text key={l.href} style={styles.footerTxt}>
							{i > 0 ? " · " : ""}
							<Text
								style={styles.footerLink}
								onPress={() => void openLink(l.href)}
								accessibilityRole="link"
							>
								{l.label}
							</Text>
						</Text>
					))}
					{session ? (
						<Text style={styles.footerTxt}>
							{" · "}
							<Text
								style={styles.footerLink}
								onPress={confirmDeleteAccount}
								accessibilityRole="button"
							>
								Delete account
							</Text>
						</Text>
					) : null}
				</View>
				<Text style={styles.footerTxt}>
					Percho {Constants.expoConfig?.version ?? "?"}
					{buildLabel()}
				</Text>
				{/* FMLS IDX rule 13.8 — who runs and supports the listing display.
				    Only a build that shows FMLS listings has one to disclose. */}
				{LISTINGS_IN_APP && (
					<Text style={styles.footerTxt}>{TECHNICAL_ENTITY_STATEMENT}</Text>
				)}
			</View>
		</ScrollView>
	);
}

/**
 * How many verdicts the strip shows. The store keeps `RECENT_CAP` (30); this
 * is a summary, not an archive.
 */
const RECENT_SHOWN = 10;

const LINKS = [
	{ label: "Privacy", href: "https://www.percho.co/privacy" },
	{ label: "Terms", href: "https://www.percho.co/terms" },
	{ label: "Contact & support", href: "https://www.percho.co/contact" },
	// The CC BY 4.0 music credit and the photo note live on this page.
	{ label: "Credits", href: "https://www.percho.co/credits" },
] as const;

/** " (build 2)" from app.json; empty in Expo Go where there is no build. */
function buildLabel(): string {
	const build =
		Constants.expoConfig?.ios?.buildNumber ??
		Constants.expoConfig?.android?.versionCode;
	return build ? ` (build ${build})` : "";
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	title: { ...textStyles.title1, color: colors.ink, marginBottom: 12 },
	personaCard: {
		backgroundColor: colors.cta,
		borderRadius: radii.tile,
		padding: 18,
		gap: 6,
		marginBottom: 8,
	},
	eyebrow: { ...textStyles.caption, color: colors.onCardDim },
	personaName: { ...textStyles.title2, color: colors.onCard },
	line: { ...textStyles.footnote, color: colors.onCardDim },
	sectionHead: {
		...textStyles.caption,
		color: colors.ink2,
		marginTop: 22,
		marginBottom: 8,
	},
	/** White on paper is 1.09:1 — the hairline is what makes this a card. */
	card: {
		backgroundColor: colors.surface,
		borderRadius: radii.tile,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		paddingHorizontal: 14,
		paddingVertical: 6,
	},
	emptyLine: {
		...textStyles.footnote,
		color: colors.ink2,
		paddingVertical: 12,
	},
	/** A horizontal strip bleeds to the screen edge, past the page padding. */
	strip: { marginHorizontal: -20 },
	stripContent: { paddingHorizontal: 20, gap: 10 },
	// Wide enough for the two 36pt controls over the picture with air around
	// them, and for most names on two lines.
	recentCard: { width: 140, gap: 4 },
	recentThumb: {
		width: 140,
		height: 104,
		borderRadius: radii.tile,
		backgroundColor: colors.surface2,
		overflow: "hidden",
		marginBottom: 2,
	},
	/** The card's row of controls, where the card has it: the picture's top right. */
	recentControls: { position: "absolute", top: 6, right: 6 },
	recentTitle: { ...textStyles.footnote, fontWeight: "600", color: colors.ink },
	groupHead: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.ink2,
		paddingTop: 10,
		paddingBottom: 2,
	},
	groupHeadSplit: {
		marginTop: 6,
		paddingTop: 14,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	prioRow: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		gap: 12,
		paddingVertical: 10,
	},
	prioLabel: { ...textStyles.headline, color: colors.ink },
	prioSteps: { flexDirection: "row", gap: 7, alignItems: "center" },
	prioStep: {
		width: 14,
		height: 14,
		borderRadius: 7,
		backgroundColor: colors.surface2,
		borderWidth: 1,
		borderColor: colors.border,
	},
	prioStepOn: { backgroundColor: colors.accent, borderColor: colors.accent },
	prioStepHere: { borderColor: colors.ink },
	/** One fact off the liked places: what it is about, then the figure. */
	factRow: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		gap: 12,
		paddingVertical: 10,
	},
	factLabel: { ...textStyles.headline, color: colors.ink },
	factValue: {
		...textStyles.headline,
		flexShrink: 1,
		textAlign: "right",
		color: colors.ink,
	},
	factNote: {
		...textStyles.footnote,
		fontSize: 14,
		color: colors.ink2,
		paddingTop: 2,
		paddingBottom: 8,
	},
	/** A grouped-list row: label left, control or chevron right. */
	row: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		minHeight: 44,
		paddingVertical: 10,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	rowFirst: { borderTopWidth: 0 },
	rowGrow: { flex: 1 },
	agentCardBox: { marginTop: 8 },
	agentCard: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 12,
	},
	voiceReady: { ...textStyles.body, color: colors.pos, fontWeight: "600" },
	voiceRecord: { ...textStyles.body, color: colors.accent, fontWeight: "600" },
	agentPhoto: { width: 44, height: 44, borderRadius: 22 },
	agentPhotoEmpty: {
		backgroundColor: colors.surface2,
		alignItems: "center",
		justifyContent: "center",
	},
	agentInitials: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.ink2,
	},
	sectionHeadAccount: { ...textStyles.footnote, color: colors.ink },
	// The gap under it is what keeps it apart from the persona card.
	spotCard: { marginBottom: 26 },
	newSpotlightTxt: { ...textStyles.headline, color: colors.accent },
	spot: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 10,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	spotThumb: {
		width: 52,
		height: 70,
		borderRadius: 9,
		overflow: "hidden",
		backgroundColor: colors.surface2,
	},
	spotText: { flex: 1, minWidth: 0 },
	spotName: { ...textStyles.headline, color: colors.ink },
	spotNameLong: { fontSize: 15, lineHeight: 20 },
	rowLabel: { ...textStyles.body, color: colors.ink },
	rowSub: { ...textStyles.footnote, color: colors.ink2 },
	rowDanger: { ...textStyles.body, color: colors.neg },
	chevron: { fontSize: 26, lineHeight: 28, color: colors.ink3 },
	footer: { alignItems: "center", gap: 4, marginTop: 26 },
	footerLinks: {
		flexDirection: "row",
		flexWrap: "wrap",
		justifyContent: "center",
	},
	footerTxt: { ...textStyles.footnote, fontSize: 14, color: colors.ink3 },
	footerLink: { color: colors.ink2 },
});
