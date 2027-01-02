/**
 * One client's Community Picks list as a card (phase888; S1 + S3 in phase894;
 * drawn again in phase900 — owner: 「a 可以」 off the v4 design, after
 * 「为啥第一个pick是浅颜色的？」 and 「preview应该也显示pick的名字」):
 *
 *   (LC) Lily & Tom Chen ············ [Opened]
 *        Suwanee families under $750K
 *        [cover][cover♥][cover][cover✕] +2
 *        ♥ 2 · ✕ 1 · 1 note · watched 4 of 6
 *
 * The covers are always in full colour: phase894 faded the ones the client
 * had not looked at, and a list opened but not yet watched read as disabled.
 * What they looked at is said in figures on the last line instead. Every card
 * has the same four lines at the same insets; nothing wraps.
 *
 * With `actions` the card slides aside to them (phase1170, `SwipeRow`): the
 * edge stays where it is and what is in it moves.
 */
import { router } from "expo-router";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import type { PickListItem } from "../../lib/agent/api";
import { peopleSummary } from "../../lib/agent/people";
import {
	type PickStatusTone,
	initials,
	onlyPlace,
	pickName,
	pickStatus,
	pickSummary,
} from "../../lib/agent/picks";
import { coverWideUrl } from "../../lib/api/base";
import { colors, explore, radii, redline } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { type SwipeAction, SwipeRow } from "../messages/SwipeRow";

/** Covers drawn before "+n". */
const STRIP = 6;
const COVER = 36;
const AVATAR = 32;
const INSET = AVATAR + 10;

export function PickRow({
	pick,
	actions,
}: {
	pick: PickListItem;
	/** What a pull to the left shows; none, and the card does not slide. */
	actions?: readonly SwipeAction[];
}) {
	const status = pickStatus(pick);
	const marks = pick.marks ?? [];
	const more = marks.length - STRIP;
	const card = (
		<Pressable
			style={({ pressed }) => [
				styles.card,
				pick.closed && styles.closed,
				pressed && styles.down,
			]}
			onPress={() =>
				router.push({ pathname: "/agent/picks/[id]", params: { id: pick.id } })
			}
			accessibilityRole="button"
			accessibilityLabel={`${pick.clientName}. ${pickName(pick)}. ${status.label}`}
		>
			<View style={styles.head}>
				<View style={styles.avatar}>
					<Text style={styles.initials}>{initials(pick.clientName)}</Text>
				</View>
				<Text style={styles.name} numberOfLines={1}>
					{pick.clientName}
				</Text>
				<Text style={[styles.status, TONE[status.tone]]}>{status.label}</Text>
			</View>
			<Text
				style={[styles.picks, onlyPlace(pick) !== null && styles.place]}
				numberOfLines={1}
			>
				{pickName(pick)}
			</Text>
			{marks.length > 0 ? (
				<View style={styles.strip}>
					{marks.slice(0, STRIP).map((m) => (
						<View key={m.id} style={styles.coverBox}>
							<View style={styles.cover}>
								{m.cover ? (
									<Image
										resizeMethod="resize"
										source={{ uri: coverWideUrl(m.cover) }}
										style={StyleSheet.absoluteFill}
									/>
								) : null}
							</View>
							{/* A maybe comes from a buyer's own page (phase1063). */}
							{(m.answer ?? m.verdict) ? (
								<View
									style={[
										styles.mark,
										(m.answer ?? m.verdict) === "like"
											? styles.like
											: (m.answer ?? m.verdict) === "maybe"
												? styles.maybe
												: styles.pass,
									]}
								>
									<Text style={styles.markTxt}>
										{(m.answer ?? m.verdict) === "like"
											? "♥"
											: (m.answer ?? m.verdict) === "maybe"
												? "?"
												: "✕"}
									</Text>
								</View>
							) : null}
						</View>
					))}
					{more > 0 ? <Text style={styles.more}>+{more}</Text> : null}
				</View>
			) : null}
			<View style={styles.foot}>
				<PickSummary pick={pick} />
			</View>
		</Pressable>
	);
	return (
		<View style={styles.frame}>
			{actions ? <SwipeRow actions={actions}>{card}</SwipeRow> : card}
		</View>
	);
}

/** "♥ 2 · ✕ 1 · watched 4 of 6": what the client did with a list. */
export function PickSummary({ pick }: { pick: PickListItem }) {
	return (
		<Text style={styles.summary} numberOfLines={1}>
			{/* The hearts red, as everywhere in the app (phase914; owner:
			    「agent community picks preview的爱心是黑色的」). */}
			{(pick.shared ? peopleSummary(pick) : pickSummary(pick))
				.split(/(♥)/)
				.map((part, i) =>
					part === "♥" ? (
						// biome-ignore lint/suspicious/noArrayIndexKey: the pieces of one fixed line
						<Text key={i} style={styles.heart}>
							♥
						</Text>
					) : (
						part
					),
				)}
		</Text>
	);
}

const TONE: Record<PickStatusTone, { color: string; backgroundColor: string }> =
	{
		active: { color: explore.posInk, backgroundColor: explore.posBg },
		draft: { color: colors.ink2, backgroundColor: colors.surface2 },
		closed: { color: colors.ink3, backgroundColor: colors.surface2 },
	};

const styles = StyleSheet.create({
	/** Clipped, so an action ends at the card's rounded edge. */
	frame: {
		backgroundColor: colors.surface,
		borderRadius: radii.tile + 2,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		marginBottom: 10,
		overflow: "hidden",
	},
	card: {
		paddingHorizontal: 14,
		paddingTop: 12,
		paddingBottom: 12,
	},
	closed: { opacity: 0.6 },
	down: { opacity: 0.85 },
	head: { flexDirection: "row", alignItems: "center", gap: 10 },
	avatar: {
		width: AVATAR,
		height: AVATAR,
		borderRadius: AVATAR / 2,
		backgroundColor: colors.surface2,
		alignItems: "center",
		justifyContent: "center",
	},
	initials: { ...textStyles.footnote, fontWeight: "700", color: colors.accent },
	name: { ...textStyles.headline, color: colors.ink, flex: 1, minWidth: 0 },
	status: {
		...textStyles.footnote,
		fontSize: 12,
		fontWeight: "700",
		borderRadius: radii.pill,
		paddingHorizontal: 9,
		paddingVertical: 2,
		overflow: "hidden",
	},
	picks: {
		...textStyles.footnote,
		color: colors.ink2,
		marginLeft: INSET,
		marginTop: 2,
	},
	/** A list of one place: its name, told from a list's title. */
	place: { color: colors.ink, fontWeight: "600" },
	strip: {
		flexDirection: "row",
		alignItems: "center",
		gap: 6,
		marginTop: 9,
		marginLeft: INSET,
	},
	coverBox: { width: COVER, height: COVER },
	cover: {
		width: COVER,
		height: COVER,
		borderRadius: 8,
		overflow: "hidden",
		backgroundColor: colors.surface2,
	},
	mark: {
		position: "absolute",
		top: -4,
		right: -4,
		width: 17,
		height: 17,
		borderRadius: 9,
		borderWidth: 1.5,
		borderColor: colors.bg,
		alignItems: "center",
		justifyContent: "center",
	},
	like: { backgroundColor: redline.saved },
	maybe: { backgroundColor: colors.accent },
	pass: { backgroundColor: colors.ink2 },
	markTxt: {
		color: colors.onCard,
		fontSize: 9,
		lineHeight: 11,
		fontWeight: "700",
	},
	more: { ...textStyles.footnote, color: colors.ink3, marginLeft: 2 },
	heart: { color: redline.saved },
	foot: { marginLeft: INSET, marginTop: 8 },
	summary: { ...textStyles.footnote, color: colors.ink2 },
});
