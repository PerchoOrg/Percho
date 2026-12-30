/**
 * A place's facts (phase1210): what research found about the place itself —
 * what it has that its neighbours do not, and what an owner lives with.
 *
 * Owner 2026-12-23, of the comparison's drawings: 「喜欢codex那个facts 甚至
 * 可以放到explore页面里」, then 「facts不错」. So the same two halves are
 * drawn in two places — a card a place on the comparison's first tab, and a
 * block under the name on the place's own page — and both open the same
 * sheet: every line, the sentence under it, and where it comes from. In a
 * card of an agent's Community Picks (phase1214) the lines open in the card,
 * as the web page's do.
 *
 * Three heads since phase1564, for the two there were (owner 2026-12-30:
 * 「good to know and tradeoff 听着有点吓人 … 我们可以分成三个档位 明显好的
 * 不好不坏的 需要注意的」; drawn on `/demos/fact-tiers-v1`, the third way): Perks
 * at the left and Good to know at the right, and under them, only where a
 * place has any, what to weigh first — Heads up. Which head a fact is under
 * is told by the server (`factTiers`). The lines are `profile.facts`, held to
 * one rule there (`cleanOwnLines`): never who lives there, never crime.
 */
import {
	type CommunityFact,
	type FactTier,
	factTiers,
} from "@percho/shared/community-profile";
import { useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { type PlaceFacts, factSource } from "../../lib/community/compare-rows";
import { trackUsage } from "../../lib/usage/track";
import { colors, explore, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { BottomSheet } from "../BottomSheet";
import { Text, useTx } from "../Text";

/**
 * "Trade-off", the comparison's first tab, as the other languages say it. The
 * feed heads a two-door question with the same English word, and there it
 * means "pick one of the two", so this one is looked up under its own key.
 */
export function useTradeOff(): string {
	const key = "Trade-off (compared)";
	const said = useTx()(key);
	return said === key ? "Trade-off" : said;
}

const HEAD: Record<FactTier, string> = {
	perk: "Perks",
	know: "Good to know",
	heads_up: "Heads up",
};

/** The round mark before a line: a plus, a dot, an exclamation mark. */
function Mark({ tier, large }: { tier: FactTier; large?: boolean }) {
	const ground = {
		perk: styles.perkMark,
		know: styles.knowMark,
		heads_up: styles.headsUpMark,
	}[tier];
	return (
		<View style={[styles.mark, large && styles.markLarge, ground]}>
			{tier === "know" ? (
				<View style={styles.dot} />
			) : (
				<Text
					style={[styles.markGlyph, large && styles.markGlyphLarge, ink(tier)]}
				>
					{tier === "perk" ? "+" : "!"}
				</Text>
			)}
		</View>
	);
}

function ink(tier: FactTier) {
	return {
		perk: styles.perkInk,
		know: styles.knowInk,
		heads_up: styles.headsUpInk,
	}[tier];
}

/** A head and its lines, as a place's page and the comparison's card print them. */
function Group({
	tier,
	facts,
}: { tier: FactTier; facts: readonly CommunityFact[] }) {
	return (
		<>
			<Text style={[styles.halfHead, ink(tier)]}>{HEAD[tier]}</Text>
			{facts.map((f) => (
				<View key={f.line} style={styles.line}>
					<Mark tier={tier} />
					<Text style={styles.lineText}>{f.line}</Text>
				</View>
			))}
		</>
	);
}

/**
 * Perks and Good to know side by side, each half as wide as it has company,
 * and Heads up across under them. A head with no line is not drawn: a place
 * with nothing to weigh says nothing of it.
 */
export function FactsHalves({
	facts,
	limit,
}: {
	facts: PlaceFacts;
	/** How many lines a head; all of them when absent. */
	limit?: number;
}) {
	const tiers = factTiers(facts);
	const of = (tier: FactTier) => tiers[tier].slice(0, limit);
	const halves = (["perk", "know"] as const).filter((t) => tiers[t].length > 0);
	const headsUp = of("heads_up");
	if (halves.length + headsUp.length === 0)
		return (
			<View style={styles.halves}>
				<View style={styles.half}>
					<Text style={styles.none}>Nothing found yet.</Text>
				</View>
			</View>
		);
	return (
		<>
			{halves.length > 0 && (
				<View style={styles.halves}>
					{halves.map((tier, i) => (
						<View key={tier} style={[styles.half, i > 0 && styles.halfSecond]}>
							<Group tier={tier} facts={of(tier)} />
						</View>
					))}
				</View>
			)}
			{headsUp.length > 0 && (
				<View style={styles.strip}>
					<Group tier="heads_up" facts={headsUp} />
				</View>
			)}
		</>
	);
}

/**
 * Every line under its head, each with its sentence and where it comes from:
 * what the place's sheet holds, and a card of picks once it is opened. Heads
 * up stands second, before the long list of what is only good to know. A head
 * with no line is not drawn.
 */
export function FactsLists({ facts }: { facts: PlaceFacts }) {
	const tiers = factTiers(facts);
	return (
		<>
			{(["perk", "heads_up", "know"] as const)
				.filter((tier) => tiers[tier].length > 0)
				.map((tier) => (
					<View key={tier}>
						<Text style={[styles.sheetHead, ink(tier)]}>{HEAD[tier]}</Text>
						{tiers[tier].map((f, i) => (
							<View
								key={f.line}
								style={[styles.fact, i > 0 && styles.factRule]}
							>
								<Mark tier={tier} large />
								<View style={styles.factBody}>
									<Text style={styles.factLine}>{f.line}</Text>
									<Text style={styles.factWhy}>{f.why}</Text>
									<Text style={styles.factSource}>{factSource(f.source)}</Text>
								</View>
							</View>
						))}
					</View>
				))}
		</>
	);
}

/** Every fact of one place, with the sentence under it and where it comes from. */
export function FactsSheet({
	name,
	facts,
	onClose,
}: {
	/** The place whose facts are open; null keeps the sheet away. */
	name: string | null;
	facts: PlaceFacts;
	onClose: () => void;
}) {
	const count = facts.good.length + facts.watch.length;
	return (
		<BottomSheet visible={name !== null} detent="large" onClose={onClose}>
			{name !== null && (
				<ScrollView contentContainerStyle={styles.sheet}>
					<Text style={styles.sheetTitle}>{name}</Text>
					<Text style={styles.sheetSub}>
						{count} facts about the place itself, each with where it comes from.
					</Text>
					<FactsLists facts={facts} />
				</ScrollView>
			)}
		</BottomSheet>
	);
}

/** "All 12 ›" — the way into a place's sheet. */
export function FactsButton({
	count,
	onPress,
}: {
	count: number;
	onPress: () => void;
}) {
	return (
		<Pressable
			style={styles.button}
			onPress={onPress}
			hitSlop={8}
			accessibilityRole="button"
		>
			<Text style={styles.buttonText}>All {count} ›</Text>
		</Pressable>
	);
}

/**
 * One place's facts as a card: the comparison's first tab. A few lines a
 * head, as on the place's own page, and the rest behind "All N ›": each has
 * ten or more since the Facts were made again, and a card of all of them was
 * a page long (phase1553).
 */
export function FactsCard({
	name,
	thumbUrl,
	facts,
	face,
	limit,
	onOpen,
}: {
	name: string;
	thumbUrl?: string | undefined;
	/** All of them: what the sheet holds, and the button counts. */
	facts: PlaceFacts;
	/** What the card prints of them. */
	face: PlaceFacts;
	/** How many lines a head; all of `face` when absent. */
	limit?: number;
	onOpen: () => void;
}) {
	const count = facts.good.length + facts.watch.length;
	return (
		<View style={styles.card}>
			<View style={styles.cardHead}>
				{thumbUrl ? (
					<Image
						resizeMethod="resize"
						source={{ uri: thumbUrl }}
						style={styles.thumb}
					/>
				) : (
					<View style={styles.thumb} />
				)}
				<Text style={styles.cardName} numberOfLines={1}>
					{name}
				</Text>
				{count > 0 && <FactsButton count={count} onPress={onOpen} />}
			</View>
			<FactsHalves facts={face} {...(limit ? { limit } : {})} />
		</View>
	);
}

/**
 * The block on the place's own page, under its name and above its tiles:
 * two lines a head, and the sheet behind "All N ›". Nothing where research
 * found no fact.
 *
 * `title` is from the days a metro area's page printed one block a group of
 * its Facts (phase1461); it prints one block now, as a city's does.
 */
export function FactsBlock({
	name,
	slug,
	facts,
	title = "Facts",
}: { name: string; slug: string; facts: PlaceFacts; title?: string }) {
	const [open, setOpen] = useState(false);
	const count = facts.good.length + facts.watch.length;
	if (count === 0) return null;
	return (
		<View style={[styles.card, styles.block]}>
			<View style={styles.cardHead}>
				<Text style={styles.blockTitle}>{title}</Text>
				<FactsButton
					count={count}
					onPress={() => {
						trackUsage({ type: "facts_open", from: "place", place: slug });
						setOpen(true);
					}}
				/>
			</View>
			<FactsHalves facts={facts} limit={2} />
			<FactsSheet
				name={open ? name : null}
				facts={facts}
				onClose={() => setOpen(false)}
			/>
		</View>
	);
}

/**
 * The facts in a community's card of an agent's Community Picks, edge to edge
 * under its figures: two lines a head, and every line in their place once
 * "All N ›" is touched. The web page draws the same (`app/p/[code]/PlaceFacts.tsx`).
 */
export function FactsInCard({
	facts,
	onOpen,
}: { facts: PlaceFacts; onOpen: () => void }) {
	const [open, setOpen] = useState(false);
	return (
		<View style={styles.inCard}>
			<View style={styles.cardHead}>
				<Text style={styles.blockTitle}>Facts</Text>
				{open ? (
					<Pressable
						style={styles.button}
						onPress={() => setOpen(false)}
						hitSlop={8}
						accessibilityRole="button"
					>
						<Text style={styles.buttonText}>Less</Text>
					</Pressable>
				) : (
					<FactsButton
						count={facts.good.length + facts.watch.length}
						onPress={() => {
							onOpen();
							setOpen(true);
						}}
					/>
				)}
			</View>
			{open ? (
				<View style={styles.opened}>
					<FactsLists facts={facts} />
				</View>
			) : (
				<FactsHalves facts={facts} limit={2} />
			)}
		</View>
	);
}

const MARK = 16;

const styles = StyleSheet.create({
	card: {
		backgroundColor: colors.surface,
		borderRadius: radii.card - 8,
		overflow: "hidden",
	},
	// On the place's page the card stands on white: a hairline tells it apart.
	block: { borderWidth: 1, borderColor: colors.border, marginTop: 16 },
	// Over the 14 the picks' card keeps at its sides.
	inCard: {
		marginTop: 14,
		marginHorizontal: -14,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
	},
	opened: {
		paddingHorizontal: 14,
		paddingBottom: 4,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	cardHead: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		paddingHorizontal: 14,
		paddingTop: 11,
		paddingBottom: 10,
	},
	thumb: {
		width: 34,
		height: 34,
		borderRadius: 9,
		backgroundColor: colors.surface2,
	},
	cardName: {
		...textStyles.headline,
		fontSize: 17.5,
		fontWeight: "800",
		color: colors.ink,
		flex: 1,
	},
	blockTitle: { ...textStyles.sectionHead, color: colors.ink, flex: 1 },
	button: {
		backgroundColor: explore.posBg,
		borderRadius: radii.pill,
		paddingHorizontal: 11,
		paddingVertical: 6,
	},
	buttonText: {
		...textStyles.footnote,
		fontSize: 12.5,
		fontWeight: "700",
		color: explore.posInk,
	},

	halves: {
		flexDirection: "row",
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	half: { flex: 1, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 13 },
	halfSecond: {
		borderLeftWidth: StyleSheet.hairlineWidth,
		borderLeftColor: colors.border,
	},
	strip: {
		paddingHorizontal: 12,
		paddingTop: 10,
		paddingBottom: 6,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
		backgroundColor: explore.negWash,
	},
	halfHead: {
		...textStyles.caption,
		fontSize: 10.5,
		fontWeight: "700",
		letterSpacing: 0.6,
		marginBottom: 8,
	},
	line: {
		flexDirection: "row",
		alignItems: "flex-start",
		gap: 7,
		marginBottom: 7,
	},
	lineText: {
		...textStyles.footnote,
		fontSize: 13.5,
		lineHeight: 17,
		color: colors.ink,
		flex: 1,
	},
	none: { ...textStyles.footnote, fontSize: 13, color: colors.ink3 },
	mark: {
		width: MARK,
		height: MARK,
		borderRadius: MARK / 2,
		alignItems: "center",
		justifyContent: "center",
		marginTop: 1,
	},
	markLarge: { width: 20, height: 20, borderRadius: 10, marginTop: 1 },
	markGlyph: { fontSize: 13, lineHeight: 15, fontWeight: "700" },
	markGlyphLarge: { fontSize: 15, lineHeight: 18 },
	perkMark: { backgroundColor: explore.posBg },
	knowMark: { backgroundColor: colors.surface2 },
	headsUpMark: { backgroundColor: explore.negBg },
	dot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: colors.ink3 },
	perkInk: { color: explore.posInk },
	knowInk: { color: colors.ink2 },
	headsUpInk: { color: explore.negInk },

	sheet: { paddingHorizontal: 18, paddingTop: 6, paddingBottom: 36 },
	sheetTitle: { ...textStyles.title2, color: colors.ink },
	sheetSub: {
		...textStyles.footnote,
		fontSize: 13,
		color: colors.ink2,
		marginTop: 4,
	},
	sheetHead: {
		...textStyles.caption,
		fontSize: 11,
		fontWeight: "700",
		marginTop: 18,
		marginBottom: 2,
	},
	fact: { flexDirection: "row", gap: 10, paddingVertical: 10 },
	factRule: {
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	factBody: { flex: 1 },
	factLine: {
		...textStyles.footnote,
		fontSize: 16,
		fontWeight: "700",
		lineHeight: 20,
		color: colors.ink,
	},
	factWhy: {
		...textStyles.footnote,
		fontSize: 14,
		lineHeight: 20,
		color: colors.ink2,
		marginTop: 3,
	},
	factSource: { ...textStyles.note, color: colors.ink3, marginTop: 4 },
});
