/**
 * "Send to a client" from a looked-up home (phase977; `/demos/address-lookup-v2`
 * screen 8). Sending is adding: the place joins that client's Community
 * Picks, so their ♥, ✕ and notes come back where the agent already reads
 * them, and the link sent is their list's own, landing on the place's card.
 * "New client" starts Send picks with the place already ticked.
 */
import { PICKS_MAX } from "@percho/shared/picks";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
	ActivityIndicator,
	Alert,
	Pressable,
	ScrollView,
	Share,
	StyleSheet,
	Text,
	TextInput,
	View,
} from "react-native";
import { type PickTile, getPick, updatePick } from "../../lib/agent/api";
import {
	initials,
	pickLine,
	picksInOrder,
	sendText,
} from "../../lib/agent/picks";
import { haptics } from "../../lib/haptics";
import { useAgentStore } from "../../state/agent";
import { draftInProgress, usePicksDraft } from "../../state/picks-draft";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { BottomSheet } from "../BottomSheet";

export function SendToClient({
	visible,
	place,
	message,
	userId,
	onClose,
}: {
	visible: boolean;
	place: PickTile;
	/** Drafted for the agent to change. */
	message: string;
	userId: string;
	onClose: () => void;
}) {
	const picks = useAgentStore((s) => s.picks);
	const loadPicks = useAgentStore((s) => s.loadPicks);
	const open = picksInOrder(picks).filter((p) => !p.closed);
	const [chosen, setChosen] = useState<string | null>(null);
	const [text, setText] = useState(message);
	const [busy, setBusy] = useState(false);

	useEffect(() => {
		if (!visible) return;
		setText(message);
		setChosen(null);
	}, [visible, message]);

	const newClient = () => {
		const start = () => {
			usePicksDraft.getState().reset(userId, {
				ticked: [place.id],
				tiles: { [place.id]: place },
			});
			onClose();
			router.push("/agent/picks/new");
		};
		if (!draftInProgress(usePicksDraft.getState().draft, userId))
			return start();
		Alert.alert(
			"Start new picks?",
			"The picks you were making will be set aside.",
			[
				{ text: "Cancel", style: "cancel" },
				{ text: "Start new", onPress: start },
			],
		);
	};

	const send = async () => {
		if (!chosen || busy) return;
		setBusy(true);
		const r = await getPick(chosen);
		if (!r.ok) {
			setBusy(false);
			Alert.alert("Couldn’t open that list", "Please try again.");
			return;
		}
		const pick = r.data.pick;
		const cityIds = pick.places
			.filter((p) => p.kind === "city")
			.map((p) => p.id);
		const communityIds = pick.places
			.filter((p) => p.kind !== "city")
			.map((p) => p.id);
		const has = [...cityIds, ...communityIds].includes(place.id);
		if (!has && cityIds.length + communityIds.length >= PICKS_MAX) {
			setBusy(false);
			Alert.alert(
				"That list is full",
				`A list holds ${PICKS_MAX} places. Take one out of ${pick.clientName}’s list first, or send this to a new client.`,
			);
			return;
		}
		if (!has) {
			const added = await updatePick(
				chosen,
				place.kind === "city"
					? { cityIds: [...cityIds, place.id] }
					: { communityIds: [...communityIds, place.id] },
			);
			if (!added.ok) {
				setBusy(false);
				Alert.alert("Couldn’t add it", "Please try again.");
				return;
			}
		}
		setBusy(false);
		const shared = await Share.share({
			message: sendText(text, `${pick.url}#${place.slug}`),
		}).catch(() => null);
		if (shared?.action === Share.sharedAction && pick.draft) {
			await updatePick(chosen, { shared: true });
		}
		haptics.press();
		void loadPicks();
		onClose();
	};

	return (
		<BottomSheet visible={visible} detent="large" onClose={onClose}>
			<ScrollView
				contentContainerStyle={styles.body}
				keyboardShouldPersistTaps="handled"
			>
				<Text style={styles.title}>Send {place.name} to…</Text>
				<Text style={styles.sub}>It joins their Community Picks.</Text>
				{open.map((p) => {
					const on = p.id === chosen;
					return (
						<Pressable
							key={p.id}
							style={styles.row}
							onPress={() => setChosen(on ? null : p.id)}
							accessibilityRole="radio"
							accessibilityState={{ selected: on }}
						>
							<View style={[styles.tick, on && styles.tickOn]}>
								{on ? <Text style={styles.tickTxt}>✓</Text> : null}
							</View>
							<View style={styles.face}>
								<Text style={styles.faceTxt}>{initials(p.clientName)}</Text>
							</View>
							<View style={styles.rowText}>
								<Text style={styles.name} numberOfLines={1}>
									{p.clientName}
								</Text>
								<Text style={styles.line} numberOfLines={1}>
									{pickLine(p)}
								</Text>
							</View>
						</Pressable>
					);
				})}
				<Pressable
					style={styles.row}
					onPress={newClient}
					accessibilityRole="button"
				>
					<Text style={styles.plus}>＋</Text>
					<Text style={styles.newClient}>New client</Text>
				</Pressable>
				<Text style={styles.label}>Your message</Text>
				<TextInput
					style={styles.note}
					value={text}
					onChangeText={setText}
					multiline
					placeholder="A line to go with the link"
					placeholderTextColor={colors.ink3}
				/>
				<Pressable
					style={[styles.btn, !chosen && styles.btnOff]}
					onPress={() => void send()}
					disabled={!chosen || busy}
					accessibilityRole="button"
				>
					{busy ? (
						<ActivityIndicator color="#FFFFFF" />
					) : (
						<Text style={[styles.btnTxt, !chosen && styles.btnTxtOff]}>
							Add and send
						</Text>
					)}
				</Pressable>
			</ScrollView>
		</BottomSheet>
	);
}

const styles = StyleSheet.create({
	body: { paddingHorizontal: 20, paddingBottom: 40 },
	title: { ...textStyles.headline, color: colors.ink },
	sub: {
		...textStyles.footnote,
		color: colors.ink2,
		marginTop: 2,
		marginBottom: 8,
	},
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		paddingVertical: 10,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
	},
	tick: {
		width: 22,
		height: 22,
		borderRadius: 11,
		borderWidth: 1.5,
		borderColor: colors.border,
		alignItems: "center",
		justifyContent: "center",
	},
	tickOn: { backgroundColor: colors.cta, borderColor: colors.cta },
	tickTxt: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
	face: {
		width: 34,
		height: 34,
		borderRadius: 17,
		backgroundColor: colors.surface2,
		alignItems: "center",
		justifyContent: "center",
	},
	faceTxt: { ...textStyles.footnote, fontWeight: "700", color: colors.cta },
	rowText: { flex: 1 },
	name: { ...textStyles.body, fontWeight: "600", color: colors.ink },
	line: { ...textStyles.caption, color: colors.ink2, marginTop: 1 },
	plus: { width: 22, textAlign: "center", fontSize: 18, color: colors.cta },
	newClient: { ...textStyles.body, fontWeight: "600", color: colors.cta },
	label: {
		...textStyles.caption,
		color: colors.ink2,
		marginTop: 16,
		marginBottom: 4,
	},
	note: {
		...textStyles.body,
		color: colors.ink,
		backgroundColor: colors.surface2,
		borderRadius: radii.tile,
		paddingHorizontal: 12,
		paddingTop: 10,
		paddingBottom: 10,
		minHeight: 80,
		textAlignVertical: "top",
	},
	btn: {
		marginTop: 14,
		backgroundColor: colors.cta,
		borderRadius: radii.btn,
		minHeight: 50,
		alignItems: "center",
		justifyContent: "center",
	},
	btnOff: { backgroundColor: colors.border },
	btnTxt: { ...textStyles.headline, color: "#FFFFFF" },
	btnTxtOff: { color: colors.ink2 },
});
