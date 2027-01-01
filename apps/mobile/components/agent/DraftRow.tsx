/**
 * A Send picks draft as a card among the lists (phase904; owner: 「agent 页面的
 * draft 放到community picks 下面 是一个draft state」): the same lines as a
 * sent list's card — who it is for, the state ("Draft"), the picks' name, the
 * chosen covers — and where it stopped, to continue or discard.
 */
import { picksName } from "@percho/shared/picks";
import { router } from "expo-router";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { placeCounts } from "../../lib/agent/api";
import { initials } from "../../lib/agent/picks";
import type { PicksDraft } from "../../state/picks-draft";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { STEP_NAMES } from "./picks/flow-ui";

const STRIP = 6;
const COVER = 36;
const AVATAR = 32;
const INSET = AVATAR + 10;

export function DraftRow({
	draft,
	onOpen,
	onDiscard,
}: {
	draft: PicksDraft;
	/** One kept beside the picks in hand is taken up first (phase1172). */
	onOpen?: () => void;
	onDiscard: () => void;
}) {
	const who =
		draft.clients.length > 0
			? draft.clients.join(", ")
			: draft.anyone
				? "Anyone with the link"
				: "New picks";
	const name = draft.nameEdited
		? draft.name
		: picksName(
				draft.clients,
				draft.filters,
				placeCounts(draft.ticked, (id) => draft.tiles[id]),
			);
	const step = Math.min(4, draft.step);
	const covers = draft.ticked.flatMap((id) => draft.tiles[id]?.cover ?? []);
	return (
		<Pressable
			style={({ pressed }) => [styles.card, pressed && styles.down]}
			onPress={() => {
				onOpen?.();
				router.push("/agent/picks/new");
			}}
			accessibilityRole="button"
			accessibilityLabel={`Draft for ${who}. Continue`}
		>
			<View style={styles.head}>
				<View style={styles.avatar}>
					<Text style={styles.initials}>
						{draft.clients[0] ? initials(draft.clients[0]) : "＋"}
					</Text>
				</View>
				<Text style={styles.name} numberOfLines={1}>
					{who}
				</Text>
				<Text style={styles.status}>Draft</Text>
			</View>
			<Text style={styles.picks} numberOfLines={1}>
				{name}
			</Text>
			{covers.length > 0 ? (
				<View style={styles.strip}>
					{covers.slice(0, STRIP).map((uri) => (
						<Image
							resizeMethod="resize"
							key={uri}
							source={{ uri }}
							style={styles.cover}
						/>
					))}
					{covers.length > STRIP ? (
						<Text style={styles.more}>+{covers.length - STRIP}</Text>
					) : null}
				</View>
			) : null}
			<View style={styles.foot}>
				<Text style={styles.summary} numberOfLines={1}>
					Stopped at {STEP_NAMES[step - 1] ?? "Clients"} · Continue ›
				</Text>
				<Pressable
					onPress={onDiscard}
					hitSlop={10}
					accessibilityRole="button"
					accessibilityLabel="Discard the draft"
				>
					<Text style={styles.discard}>Discard</Text>
				</Pressable>
			</View>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	card: {
		backgroundColor: colors.surface,
		borderRadius: radii.tile + 2,
		borderWidth: 1.5,
		borderStyle: "dashed",
		borderColor: colors.seriesMuted,
		paddingHorizontal: 14,
		paddingTop: 12,
		paddingBottom: 12,
		marginBottom: 10,
	},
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
		color: colors.ink2,
		borderWidth: 1,
		borderColor: colors.seriesMuted,
		borderStyle: "dashed",
		borderRadius: radii.pill,
		paddingHorizontal: 9,
		paddingVertical: 1,
		overflow: "hidden",
	},
	picks: {
		...textStyles.footnote,
		color: colors.ink2,
		marginLeft: INSET,
		marginTop: 2,
	},
	strip: {
		flexDirection: "row",
		alignItems: "center",
		gap: 6,
		marginTop: 9,
		marginLeft: INSET,
	},
	cover: {
		width: COVER,
		height: COVER,
		borderRadius: 8,
		backgroundColor: colors.surface2,
	},
	more: { ...textStyles.footnote, color: colors.ink3, marginLeft: 2 },
	foot: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		marginLeft: INSET,
		marginTop: 8,
	},
	summary: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.accent,
		flexShrink: 1,
	},
	discard: { ...textStyles.footnote, color: colors.ink3 },
});
