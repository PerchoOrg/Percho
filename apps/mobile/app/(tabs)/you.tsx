/**
 * You tab (spec-v3 05 §5.3) — recent, preferences, the way to Settings, and
 * the foot.
 *
 * ── phase1161 (owner, 2026-12-23: 「重新设计you tab」, three drawings,
 *    `/demos/you-tab-v4` … `v6`, then 「做」) ─────────────────────────────────
 *   · Signed out, the way in is a card under the title: a line and a
 *     full-width button (「好」 to "A"). It was a green "Sign in" at the
 *     title's right (phase674; 2026-12-04: 「注册的按钮不明显」 had made it
 *     a filled button).
 *   · The title's right is an agent's photo and nothing else, and opens
 *     their card (`/account`). A signed-in buyer has nothing there: what an
 *     account can do is on Settings. (2026-12-04: 「我的意思是都放到右上角」
 *     put the whole account there.)
 *   · YOUR PREFERENCES is what the buyer said and nothing else. "From the
 *     places you liked" is gone (「需要有这个部分吗？」, then 「其他按照你的
 *     想法」): four figures read off the hearted places, not to be tapped and
 *     read by nothing — and signed out, where nothing can be hearted, only
 *     ever its empty sentence. "Reset preferences" left the card for
 *     Settings (「这个能藏的深一点吗」).
 *   · Sound, Subtitles and Language are on `/settings`, one row here (「能
 *     合并吗」, 「好」): the card under the preferences had no heading and
 *     read as part of them (「your preferneces 和下面的setting都连着」), and
 *     the Account page had a "Settings" of its own. Anyone can open it, so
 *     the reason Subtitles came to this tab in phase1083 — a signed-out
 *     person could not reach the Account page — is met there.
 *   · The foot (「privacy terms credits 还有最后的注脚重新设计一下 比如
 *     contact可以单独button」, 「好」 to "a"): "Send feedback" (「这个留在
 *     you这一页面的底下」) and "Contact us" as two grey buttons — mail to
 *     hello@percho.co, back after phase670 took "Contact & support" away —
 *     then Privacy, Terms and Credits as three words apart, then the version
 *     and FMLS's line in fine print. That line's words are FMLS rule 13.8's
 *     and stay as they are, the address in it too.
 *
 * ── phase1167 (owner, 2026-12-23, his phone after that OTA) ────────────────
 *   · "You said" was thirteen rows on his account, the card a screen high:
 *     「太长了 toomuch 重新设计」. Then, of the answers themselves: 「这么多
 *     用户的选择 就真的是用户的选择了吗 … 显示这些给user有啥用呢」 — a card
 *     between films that any tap gets past is a leaning, and all of them
 *     together are 8 of the score's 100 (`@percho/shared/recommend`). His
 *     shape, drawn on `/demos/you-tab-v9` and 「做」: the card is two rows,
 *     closed until tapped, each opening in place — 「Weights - 这几个权重可以
 *     展开 / Choice - 点开后是那种小灰块的tag可以x掉」.
 *     "What matters to you" opens to the five rows of dots
 *     (`components/you/PriorityRows.tsx`; a sheet since phase1083).
 *     "Your choices" opens to the answers as grey chips, each with an × that
 *     takes it back; the count beside the row says how many. An answer can
 *     no longer be turned to its other door here (phase741's sheet is gone):
 *     taken back, the feed may ask again. `flipAnswer` and the row's `other`
 *     are still in the store and `lib/you/answered.ts`, unused.
 *   · The section is headed "Preferences" (「your preference - Preference」).
 *   · The foot is one line of five words — Feedback, Contact, Privacy,
 *     Terms, Credits (「做成小按钮类似privacy那些」, 「一行5个词」). The two
 *     grey buttons of phase1161 stood for some hours.
 *   · "What matters to you" starts open (phase1188; owner, 2026-12-23, with
 *     the two closed rows on his phone: 「what matters to you这个部分还是默认
 *     展开吧」). It still closes on a tap. "Your choices" starts closed.
 *
 * What follows is the tab's history; where it speaks of the liked places'
 * facts, the settings card, the account's picture, the footer, the answers'
 * rows or the priorities' sheet, the blocks above are what stands.
 *
 * ── phase276 layout (owner, 2026-09-11: "a lot of sections there and people
 *    will get confused") — eight sections became six ─────────────────────────
 *   · The persona card ("YOUR PERCHO TYPE", a name from a lexicon) is gone
 *     (phase1083; owner, 2026-12-20, 「全部按照推荐的做」 on
 *     `/demos/app-subtraction-v1`): it could not be tapped, nothing else used
 *     the name, and its line said hearts would change it, which they did not.
 *   · Recent — the films shown and the verdicts, as a horizontal strip
 *     (every film shown since phase822; owner, 2026-12-08: 「刷过的片子没进
 *     Recent」). Each picture carries the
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
 *     itself), which matched no page. Since phase1083 it is ONE row here —
 *     the ones set high, by name (`lib/you/priority-summary.ts`) — and the
 *     five rows with their dots are in the sheet it opens
 *     (`components/you/PrioritiesSheet.tsx`); they were five rows and twenty
 *     dots open on the page.
 *     "From the places you liked" is what their hearts have in common, as
 *     plain facts read off those places' own cards (`lib/you/liked-facts.ts`).
 *     The facts are changed by taking a heart off a place on the Saved tab
 *     (phase1083); phase730's "N places you liked" row and its list did that
 *     here until then.
 *     It replaced "From your swipes" — ten lifestyle words as share bars, fed
 *     only by trade-off answers, which the build without homes never asks.
 *     Kept as separate groups on purpose: one is a statement and one an
 *     observation, and merging them would let the app quietly overrule a
 *     stated answer. "Reset preferences" is the card's last row — it lives
 *     with what it clears (owner, 2026-09-11).
 *   · One card with no heading (phase670; owner 2026-12-04: 「you里的section
 *     太多」): Sound, Subtitles, Language (phase1123) and "Send feedback"
 *     (`/feedback`) — plain
 *     words, no line under either switch (phase1085; owner: 「sound autoplay
 *     - sound / subtitles 不要说明」).
 *     SETTINGS and ACCOUNT were headings over a row or three each. Subtitles
 *     was on the Account page until phase1083 — a page a signed-out person
 *     cannot open, so they could not turn the words off.
 *   · The account is the picture at the right of the title (phase674; owner
 *     2026-12-04: 「我的意思是都放到右上角」) — an agent's photo, else an
 *     initial; "Sign in" when signed out. It opens `/account`: the agent's
 *     card as a form, Personal Voice, "Change password", "I'm an agent",
 *     Sign out and Delete account — what the agent's card box, the ACCOUNT
 *     section and the footer held (phase442). A bare letter there (phase670)
 *     did not read as the account; phase672 tried the first row instead.
 *     Session state from `state/auth.ts`; the actions live in `lib/auth.ts`.
 *   · An agent's tools — MY SPOTLIGHTS (phase426) and COMMUNITY PICKS
 *     (phase888) — were first on this page; since phase890 they are the
 *     Agent tab's (`app/(tabs)/agent.tsx`; owner: 「you页面太长了」, 「a」).
 *     Recent stays on an agent's You tab (owner: 「Recent 需要在you tab里」),
 *     and so do the preferences, open — phase890 folded them to one row,
 *     phase935 undid it (owner: 「preference 不要隐藏」).
 *     Any other
 *     signed-in account gets one row on the Account page, "I'm an agent"
 *     (owner 2026-12-04: 「放进account里」), and a buyer never sees more of it.
 *   · The Community Picks an agent sent this buyer (phase912; headed
 *     "Community Picks" since phase940, owner: 「you的第一个小标题应该也要
 *     community picks」) and their messages with agents (phase1137) were this
 *     tab's first sections. Both are the Messages tab's since phase1148
 *     (owner 2026-12-22: 「方案a比较好」 off `/demos/messages-tab-v1`; the
 *     page named the earlier word it takes back) — an agent's are on the
 *     Agent tab. This tab is the buyer's own: what they watched, what they
 *     want, their settings.
 *   · The policy pages and the version are references, not settings — plain
 *     text under the last card, no heading. "Contact & support" left with
 *     phase670 (Send feedback replaces it); account deletion is on `/account`.
 */
import { TECHNICAL_ENTITY_STATEMENT } from "@percho/shared/fmls";
import Constants from "expo-constants";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
	Image,
	Text as NativeText,
	Pressable,
	ScrollView,
	StyleSheet,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AgentRow } from "../../components/AgentRow";
import { Text } from "../../components/Text";
import { CardCorner } from "../../components/cards/CardCorner";
import { PriorityRows } from "../../components/you/PriorityRows";
import { useFeedPool } from "../../hooks/use-feed-pool";
import { useHomesOn } from "../../hooks/use-test-homes";
import { unitHref, unitInPool } from "../../lib/feed/metro-area";
import type { RecentEntry, RecentPlace } from "../../lib/feed/recent";
import { haptics } from "../../lib/haptics";
import { LISTINGS_IN_APP } from "../../lib/listings-in-app";
import { openLink } from "../../lib/open-link";
import { openPlace } from "../../lib/place/open-card";
import { answeredRows } from "../../lib/you/answered";
import { nameInitials } from "../../lib/you/initial";
import { prioritySummary } from "../../lib/you/priority-summary";
import { useAgentStore } from "../../state/agent";
import { useAuthStore } from "../../state/auth";
import { useFeedSession } from "../../state/feed-session";
import { useFunnelStore } from "../../state/funnel";
import { useLangStore } from "../../state/lang";
import { usePriorityStore } from "../../state/priorities";
import { startAgent } from "../../state/role-ask";
import { useSavedStore } from "../../state/saved";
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
 * verdict back — the place stays in this strip with neither lit, and can be
 * dealt again.
 *
 * Lit is read off the ROW, not off Saved or the hidden list: a like or a pass
 * swiped before phase414 saved and hid nothing, and it is still the verdict
 * this row is showing. A row with no verdict — a film only shown (phase822) —
 * lights its heart from Saved, for a place hearted before it fell off the list.
 *
 * The rest of the tile opens the place (phase496; owner: 「you里面
 * history的小区也要能点击进去」): its card, in a deck of the strip's places
 * (phase1469); a home's page. A city is a page only once it has a film
 * (`citySlug`); without one its tile stays still.
 */
function RecentTile({
	entry,
	href,
	onOpen,
}: { entry: RecentEntry; href?: string; onOpen: (href: string) => void }) {
	const bringBack = useFeedSession((s) => s.bringBack);
	const saved = useSavedStore((s) => s.isSaved(entry.id));
	const liked =
		entry.verdict === "right" || (entry.verdict === undefined && saved);
	const hidden = entry.verdict === "left";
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
				if (href) onOpen(href);
			}}
			accessibilityRole={href ? "link" : undefined}
			accessibilityLabel={entry.title}
		>
			<View style={styles.recentThumb}>
				{entry.thumbUrl ? (
					<Image
						resizeMethod="resize"
						source={{ uri: entry.thumbUrl }}
						style={StyleSheet.absoluteFill}
					/>
				) : null}
				<View style={styles.recentControls}>
					<CardCorner
						inline
						hide={{
							on: hidden,
							onPress: () =>
								hidden ? bringBack(entry.id) : toggleDislike(place),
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
	unitHrefOf: (unitId: string) => string | undefined,
): string | undefined {
	if (entry.kind === "community") return `/community/${entry.id}`;
	if (entry.kind === "listing") return `/listing/${entry.id}`;
	return entry.geoUnitId ? unitHrefOf(entry.geoUnitId) : undefined;
}

export default function YouTab() {
	const insets = useSafeAreaInsets();
	const homesOn = useHomesOn();
	const signals = useFeedSession((s) => s.signals);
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
	// The five to set start open (phase1188); the answers start closed: they
	// are looked at now and then, and can be a screen of chips.
	const [prioritiesOpen, setPrioritiesOpen] = useState(true);
	const [choicesOpen, setChoicesOpen] = useState(false);

	const lang = useLangStore((s) => s.lang);

	const session = useAuthStore((s) => s.session);
	const agentFor = useAgentStore((s) => s.userId);
	const agentOwn = agentFor !== null && agentFor === session?.user.id;
	const agent = useAgentStore((s) => s.agent);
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

	const strip = recent.slice(0, RECENT_SHOWN);
	const hrefOf = (e: RecentEntry) =>
		recentHref(e, (unit) => unitHref(unitInPool(pool, unit)));

	/**
	 * The place questions answered, as the doors chosen read (phase427) — each
	 * a chip that can be taken back (phase1167).
	 */
	const said = useMemo(() => answeredRows(signals.answers), [signals.answers]);
	const removeAnswer = useFeedSession((s) => s.removeAnswer);

	return (
		<ScrollView
			style={styles.screen}
			contentContainerStyle={{
				paddingTop: insets.top + 12,
				paddingBottom: insets.bottom + 32,
				paddingHorizontal: 20,
			}}
		>
			{/* The title, and at its right an agent's own photo — the way to
			    their card. Nobody else has anything there (phase1161). */}
			<View style={styles.top}>
				<Text style={styles.title}>You</Text>
				{agentOwn && agent ? (
					<Pressable
						onPress={() => router.push("/account")}
						hitSlop={8}
						accessibilityRole="button"
						accessibilityLabel="Your agent card"
					>
						{agent.photoUrl ? (
							<Image
								resizeMethod="resize"
								source={{ uri: agent.photoUrl }}
								style={styles.me}
							/>
						) : (
							<View style={styles.me}>
								<NativeText style={styles.meTxt}>
									{nameInitials(agent.name)}
								</NativeText>
							</View>
						)}
					</Pressable>
				) : null}
			</View>

			{/* Signed out: what an account is for, and the one green button on
			    the page (`/demos/you-tab-v4`, "A"); under it, an agent's way in
			    (phase1514, `/demos/content-first-v1`) — signed in, that is the
			    account page's "I'm an agent". */}
			{!session && (
				<>
					<View style={styles.signIn}>
						<Text style={styles.signInHead}>Sign in to Percho</Text>
						<Text style={styles.signInSub}>
							Save the places you like and message agents.
						</Text>
						<Pressable
							onPress={() => router.push("/auth")}
							onPressIn={() => haptics.press()}
							accessibilityRole="button"
							style={({ pressed }) => [
								styles.signInBtn,
								pressed && styles.down,
							]}
						>
							<Text style={styles.signInTxt}>Sign in or create account</Text>
						</Pressable>
					</View>
					<View style={styles.agentRow}>
						<AgentRow
							support="Branded community video tours for your clients"
							onPress={() => startAgent("you")}
						/>
					</View>
				</>
			)}

			{/*
			 * RECENT — what the buyer just watched or did, and where to choose again.
			 * Rows are SNAPSHOTS taken at swipe time (`lib/feed/recent.ts`), so
			 * the strip paints instantly and shows the price the buyer actually
			 * saw. Trade-off answers are absent by construction: §1.8 rules them
			 * out of undo, and `recentEntryFor` returns null for them.
			 */}
			{recent.length > 0 && (
				<>
					<Text style={styles.sectionHead}>Recent</Text>
					<ScrollView
						horizontal
						showsHorizontalScrollIndicator={false}
						style={styles.strip}
						contentContainerStyle={styles.stripContent}
					>
						{strip.map((e) => (
							<RecentTile
								key={e.id}
								entry={e}
								href={hrefOf(e)}
								onOpen={(href) =>
									openPlace(
										strip.flatMap((x) => hrefOf(x) ?? []),
										href,
										"you",
									)
								}
							/>
						))}
					</ScrollView>
				</>
			)}

			{/* Two rows, each opening in place (phase1167). On an agent's tab too
			    (phase935; owner: 「preference 不要隐藏」 — phase890 had folded the
			    whole block to one row there). */}
			<Text style={styles.sectionHead}>Preferences</Text>
			<View style={styles.card}>
				{/* The ones set high, by name; open, the five with their dots. */}
				<Pressable
					style={[styles.row, styles.rowFirst]}
					onPress={() => setPrioritiesOpen((open) => !open)}
					accessibilityRole="button"
					accessibilityState={{ expanded: prioritiesOpen }}
				>
					<Text style={styles.rowLabel}>What matters to you</Text>
					<View style={styles.rowEnd}>
						<Text style={styles.rowValue} numberOfLines={1}>
							{prioritySummary(weights)}
						</Text>
						<NativeText
							style={[styles.chevron, prioritiesOpen ? styles.up : styles.dn]}
						>
							›
						</NativeText>
					</View>
				</Pressable>
				{prioritiesOpen && (
					<View style={styles.opened}>
						<PriorityRows />
					</View>
				)}

				{/* How many answers; open, each as a chip that can be taken back.
				    Nothing answered, no row. */}
				{said.length > 0 && (
					<>
						<Pressable
							style={styles.row}
							onPress={() => setChoicesOpen((open) => !open)}
							accessibilityRole="button"
							accessibilityState={{ expanded: choicesOpen }}
						>
							<Text style={styles.rowLabel}>Your choices</Text>
							<View style={styles.rowEnd}>
								<NativeText style={styles.rowValue}>{said.length}</NativeText>
								<NativeText
									style={[styles.chevron, choicesOpen ? styles.up : styles.dn]}
								>
									›
								</NativeText>
							</View>
						</Pressable>
						{choicesOpen && (
							<View style={[styles.opened, styles.chips]}>
								{said.map((row) => (
									<View key={row.cardId} style={styles.chip}>
										<Text style={styles.chipTxt} numberOfLines={1}>
											{row.label}
										</Text>
										<Pressable
											onPress={() => removeAnswer(row.cardId)}
											hitSlop={CHIP_SLOP}
											style={styles.chipX}
											accessibilityRole="button"
											accessibilityLabel={`Remove: ${row.prompt} ${row.label}`}
										>
											<NativeText style={styles.chipXTxt}>×</NativeText>
										</Pressable>
									</View>
								))}
							</View>
						)}
					</>
				)}
			</View>

			{/* Sound, Subtitles, Language, the account: one page (`/settings`).
			    The word is written in English too, so the row — and Language
			    behind it — is found again from a language chosen by mistake
			    (phase1123's rule for the Language row, which stood here). */}
			<View style={[styles.card, styles.lastCard]}>
				<Pressable
					style={[styles.row, styles.rowFirst]}
					onPress={() => router.push("/settings")}
					accessibilityRole="button"
				>
					<View style={styles.rowWords}>
						<Text style={styles.rowLabel}>Settings</Text>
						{lang !== "en" && (
							<NativeText style={styles.rowLabel}> · Settings</NativeText>
						)}
					</View>
					<Text style={styles.chevron}>›</Text>
				</Pressable>
			</View>

			{/* One line of words: two ways to write to us — the form
			    (`/feedback`) and mail — then the pages the store listing points
			    at, which open over the app. */}
			<View style={styles.links}>
				{FOOT.map((l) => (
					<Pressable
						key={l.label}
						onPress={l.go}
						hitSlop={LINK_SLOP}
						accessibilityRole={l.role}
					>
						<Text style={styles.link}>{l.label}</Text>
					</Pressable>
				))}
			</View>
			<View style={styles.fine}>
				<Text style={styles.fineTxt}>
					Percho {Constants.expoConfig?.version ?? "?"}
					{buildLabel()}
				</Text>
				{/* FMLS IDX rule 13.8 — who runs and supports the listing display.
				    Shown wherever this phone shows FMLS homes: they have been open
				    to everyone since phase562, while `LISTINGS_IN_APP` (homes in
				    the main feed) stayed off and hid this line with it. */}
				{(LISTINGS_IN_APP || homesOn) && (
					<Text style={styles.fineTxt}>{TECHNICAL_ENTITY_STATEMENT}</Text>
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

/** Where "Contact" writes: the address FMLS's line names. */
const CONTACT = "mailto:hello@percho.co";

const page = (href: string) => () => void openLink(href);

/** The foot's five words. A row of `lang-words` each: they are not in the JSX for the test to find. */
const FOOT = [
	{ label: "Feedback", role: "button", go: () => router.push("/feedback") },
	{ label: "Contact", role: "button", go: page(CONTACT) },
	{ label: "Privacy", role: "link", go: page("https://www.percho.co/privacy") },
	{ label: "Terms", role: "link", go: page("https://www.percho.co/terms") },
	// The CC BY 4.0 music credit and the photo note live on this page.
	{ label: "Credits", role: "link", go: page("https://www.percho.co/credits") },
] as const;

/** A link is a word; its touch is wider than it. */
const LINK_SLOP = { top: 12, bottom: 12, left: 7, right: 7 } as const;

/** A chip's × is small; its touch is not. */
const CHIP_SLOP = { top: 8, bottom: 8, left: 6, right: 8 } as const;

/** " (build 2)" from app.json; empty in Expo Go where there is no build. */
function buildLabel(): string {
	const build =
		Constants.expoConfig?.ios?.buildNumber ??
		Constants.expoConfig?.android?.versionCode;
	return build ? ` (build ${build})` : "";
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	/** The title, and an agent's picture at its right. */
	top: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		marginBottom: 12,
	},
	title: { ...textStyles.title1, color: colors.ink },
	me: {
		width: 38,
		height: 38,
		borderRadius: 19,
		backgroundColor: colors.surface2,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		alignItems: "center",
		justifyContent: "center",
	},
	meTxt: { ...textStyles.headline, color: colors.ink },
	/** White on white is 1:1 — the hairline is what makes this a card. */
	signIn: {
		borderRadius: radii.tile,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		padding: 16,
	},
	signInHead: { ...textStyles.sectionHead, color: colors.ink },
	signInSub: {
		...textStyles.footnote,
		color: colors.ink2,
		marginTop: 4,
		marginBottom: 14,
	},
	signInBtn: {
		backgroundColor: colors.cta,
		borderRadius: radii.pill,
		minHeight: 48,
		alignItems: "center",
		justifyContent: "center",
	},
	signInTxt: { ...textStyles.headline, color: colors.onCard },
	down: { opacity: 0.7 },
	agentRow: { marginTop: 12 },
	/** The Settings row's card carries no heading, so it keeps the heading's gap. */
	lastCard: { marginTop: 22 },
	/** A section's head — the app's one style for it (phase940). */
	sectionHead: {
		...textStyles.sectionHead,
		color: colors.ink,
		marginTop: 22,
		marginBottom: 10,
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
	/** What a row opens to, under it and inside the card. */
	opened: {
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
		paddingTop: 4,
		paddingBottom: 6,
	},
	chips: {
		flexDirection: "row",
		flexWrap: "wrap",
		gap: 8,
		paddingTop: 12,
		paddingBottom: 12,
	},
	/** An answer and its ×. As wide as its words, never wider than the card. */
	chip: {
		flexDirection: "row",
		alignItems: "center",
		maxWidth: "100%",
		minHeight: 34,
		borderRadius: radii.pill,
		backgroundColor: colors.surface2,
		paddingLeft: 13,
		paddingRight: 5,
		gap: 2,
	},
	chipTxt: { ...textStyles.footnote, flexShrink: 1, color: colors.ink },
	chipX: {
		width: 24,
		height: 24,
		alignItems: "center",
		justifyContent: "center",
	},
	chipXTxt: { fontSize: 18, lineHeight: 20, color: colors.ink2 },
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
	rowLabel: { ...textStyles.body, color: colors.ink },
	rowWords: { flexDirection: "row" },
	/** A row's right end: what is set, in grey, then the ›. */
	rowEnd: {
		flexShrink: 1,
		flexDirection: "row",
		alignItems: "center",
		gap: 6,
		marginLeft: 12,
	},
	rowValue: { ...textStyles.footnote, flexShrink: 1, color: colors.ink2 },
	chevron: { fontSize: 26, lineHeight: 28, color: colors.ink3 },
	/**
	 * The same mark turned: a row that opens in place, closed and open. In a
	 * box of its own width, so that turned it keeps clear of the value.
	 */
	dn: { width: 20, textAlign: "center", transform: [{ rotate: "90deg" }] },
	up: { width: 20, textAlign: "center", transform: [{ rotate: "-90deg" }] },
	links: {
		flexDirection: "row",
		flexWrap: "wrap",
		justifyContent: "center",
		// Five English words and four of these are 325 pt: one line on the
		// narrowest phone (335 pt inside the page). A longer language wraps.
		columnGap: 14,
		rowGap: 12,
		marginTop: 22,
	},
	link: { ...textStyles.footnote, color: colors.ink2 },
	fine: { alignItems: "center", gap: 4, marginTop: 14 },
	fineTxt: { ...textStyles.note, color: colors.ink3, textAlign: "center" },
});
