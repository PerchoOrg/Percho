/**
 * The agent's clients as one card (phase1137; owner 2026-12-21: 「对于agent
 * 应该有一个板块是专门维护clients的」): one row a person, whatever is latest
 * between them — a message, new homes to send, how their list is going
 * (`lib/agent/clients.ts`). A message not read yet is in bold, with a dot.
 */
import type { Client } from "@percho/shared/messages";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { PickListItem } from "../../lib/agent/api";
import { clientLine } from "../../lib/agent/clients";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { CoverMarks } from "../CoverMarks";
import { Face } from "../Face";

export function ClientList({
	clients,
	picks,
	limit = clients.length,
}: {
	clients: readonly Client[];
	/** Every list of the agent's. */
	picks: readonly PickListItem[];
	/** Rows shown before "N more". */
	limit?: number;
}) {
	const more = clients.length - limit;
	return (
		<View style={styles.card}>
			{clients.slice(0, limit).map((c, i) => (
				<ClientRow key={c.key} client={c} picks={picks} first={i === 0} />
			))}
			{more > 0 ? (
				<Pressable
					style={({ pressed }) => [styles.more, pressed && styles.down]}
					onPress={() => router.push("/agent/picks")}
					accessibilityRole="button"
				>
					<Text style={styles.moreTxt}>{more} more ›</Text>
				</Pressable>
			) : null}
		</View>
	);
}

function ClientRow({
	client,
	picks,
	first,
}: {
	client: Client;
	picks: readonly PickListItem[];
	/** The card's first row, with no line above it. */
	first: boolean;
}) {
	const row = clientLine(client, picks, new Date());
	return (
		<Pressable
			style={({ pressed }) => [
				styles.row,
				first && styles.rowFirst,
				row.closed && styles.closed,
				pressed && styles.down,
			]}
			onPress={() =>
				router.push({
					pathname: "/agent/clients/[id]",
					params: { id: client.key },
				})
			}
			accessibilityRole="button"
		>
			<Face name={client.name} photoUrl={null} size={44} />
			<View style={styles.text}>
				<View style={styles.line}>
					<Text style={styles.name} numberOfLines={1}>
						{client.name}
					</Text>
					{row.time ? <Text style={styles.time}>{row.time}</Text> : null}
				</View>
				<View style={styles.line}>
					<Text
						style={[
							styles.last,
							row.homes && styles.homes,
							client.unread && styles.unread,
						]}
						numberOfLines={1}
					>
						{row.line}
					</Text>
					{client.unread ? <View style={styles.dot} /> : null}
				</View>
				{row.about ? (
					<Text style={styles.about} numberOfLines={1}>
						{row.about}
					</Text>
				) : null}
				{row.marks.length > 0 ? (
					<View style={styles.marks}>
						<CoverMarks marks={row.marks} />
					</View>
				) : null}
			</View>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	card: {
		backgroundColor: colors.surface,
		borderRadius: radii.tile,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		paddingHorizontal: 14,
		paddingVertical: 4,
	},
	more: {
		alignItems: "center",
		justifyContent: "center",
		minHeight: 44,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	moreTxt: { ...textStyles.footnote, fontWeight: "600", color: colors.accent },
	row: {
		flexDirection: "row",
		alignItems: "flex-start",
		gap: 12,
		paddingVertical: 12,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	rowFirst: { borderTopWidth: 0 },
	closed: { opacity: 0.6 },
	down: { opacity: 0.85 },
	text: { flex: 1, minWidth: 0, gap: 2 },
	line: { flexDirection: "row", alignItems: "center", gap: 8 },
	name: { ...textStyles.headline, color: colors.ink, flex: 1 },
	time: { ...textStyles.note, color: colors.ink3 },
	last: { ...textStyles.footnote, color: colors.ink2, flex: 1 },
	homes: { color: colors.accent, fontWeight: "600" },
	unread: { color: colors.ink, fontWeight: "600" },
	about: { ...textStyles.note, color: colors.ink3 },
	marks: { marginTop: 6 },
	dot: {
		width: 9,
		height: 9,
		borderRadius: 5,
		backgroundColor: colors.accent,
	},
});
