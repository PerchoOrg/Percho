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
 * "Good to know" at the left, "Trade-off" at the right: his word for what a
 * place costs you (「喜欢tradeoff」). The lines are `profile.facts`, held to
 * one rule on the server (`cleanOwnLines`): never who lives there, never
 * crime.
 */
import type { CommunityFact } from "@percho/shared/community-profile";
import { useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { type PlaceFacts, factSource } from "../../lib/community/compare-rows";
import { trackUsage } from "../../lib/usage/track";
import { colors, explore, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { BottomSheet } from "../BottomSheet";
import { Text, useTx } from "../Text";

/**
 * "Trade-off", as the other languages say it on these screens. The feed
 * heads a two-door question with the same English word, and there it means
 * "pick one of the two"; the comparison's tab and a place's cautions each
 * mean something else, so each is looked up under a key of its own.
 */
export function useTradeOff(of: "tab" | "place"): string {
	const say = useTx();
	const key = of === "tab" ? "Trade-off (compared)" : "Trade-off (of a place)";
	const said = say(key);
	return said === key ? "Trade-off" : said;
}

function FactLine({ text, side }: { text: string; side: "good" | "watch" }) {
	return (
		<View style={styles.line}>
			<View style={[styles.mark, side === "good" ? styles.plus : styles.minus]}>
				<Text
					style={[
						styles.markGlyph,
						side === "good" ? styles.plusInk : styles.minusInk,
					]}
				>
					{side === "good" ? "+" : "−"}
				</Text>
			</View>
			<Text style={styles.lineText}>{text}</Text>
		</View>
	);
}

/** The two halves: what is good to know, and the trade-off. */
export function FactsHalves({
	facts,
	limit,
}: {
	facts: PlaceFacts;
	/** How many lines a side; all of them when absent. */
	limit?: number;
}) {
	const good = limit ? facts.good.slice(0, limit) : facts.good;
	const watch = limit ? facts.watch.slice(0, limit) : facts.watch;
	const tradeOff = useTradeOff("place");
	return (
		<View style={styles.halves}>
			<View style={styles.half}>
				<Text style={[styles.halfHead, styles.plusInk]}>Good to know</Text>
				{good.length > 0 ? (
					good.map((f) => <FactLine key={f.line} text={f.line} side="good" />)
				) : (
					<Text style={styles.none}>Nothing found yet.</Text>
				)}
			</View>
			<View style={[styles.half, styles.halfWatch]}>
				<Text style={[styles.halfHead, styles.minusInk]}>{tradeOff}</Text>
				{watch.length > 0 ? (
					watch.map((f) => <FactLine key={f.line} text={f.line} side="watch" />)
				) : (
					<Text style={styles.none}>None that we found.</Text>
				)}
			</View>
		</View>
	);
}

function SheetList({
	facts,
	side,
}: { facts: readonly CommunityFact[]; side: "good" | "watch" }) {
	return (
		<>
			{facts.map((f, i) => (
				<View key={f.line} style={[styles.fact, i > 0 && styles.factRule]}>
					<View
						style={[
							styles.mark,
							styles.markLarge,
							side === "good" ? styles.plus : styles.minus,
						]}
					>
						<Text
							style={[
								styles.markGlyph,
								styles.markGlyphLarge,
								side === "good" ? styles.plusInk : styles.minusInk,
							]}
						>
							{side === "good" ? "+" : "−"}
						</Text>
					</View>
					<View style={styles.factBody}>
						<Text style={styles.factLine}>{f.line}</Text>
						<Text style={styles.factWhy}>{f.why}</Text>
						<Text style={styles.factSource}>{factSource(f.source)}</Text>
					</View>
				</View>
			))}
		</>
	);
}

/**
 * Every line of the two sides under its head, each with its sentence and
 * where it comes from: what the place's sheet holds, a card of picks once it
 * is opened, and the foot of a sheet of a metro area's page (phase1465) — the
 * facts of that tile's topic. A side with no line has no head.
 */
export function FactsLists({ facts }: { facts: PlaceFacts }) {
	const tradeOff = useTradeOff("place");
	return (
		<>
			{facts.good.length > 0 && (
				<>
					<Text style={[styles.sheetHead, styles.plusInk]}>Good to know</Text>
					<SheetList facts={facts.good} side="good" />
				</>
			)}
			{facts.watch.length > 0 && (
				<>
					<Text style={[styles.sheetHead, styles.minusInk]}>{tradeOff}</Text>
					<SheetList facts={facts.watch} side="watch" />
				</>
			)}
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
 * side, as on the place's own page, and the rest behind "All N ›": each has
 * ten or more since the Facts were made again, and a card of all of them was
 * a page long (phase1550).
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
	/** How many lines a side; all of `face` when absent. */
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
 * two lines a side, and the sheet behind "All N ›". Nothing where research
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
 * under its figures: two lines a side, and every line in their place once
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
	halfWatch: {
		backgroundColor: explore.negWash,
		borderLeftWidth: StyleSheet.hairlineWidth,
		borderLeftColor: colors.border,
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
	plus: { backgroundColor: explore.posBg },
	minus: { backgroundColor: explore.negBg },
	plusInk: { color: explore.posInk },
	minusInk: { color: explore.negInk },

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
