/**
 * Saved picks, opened (phase902; owner: 「my saved picks 改成 saved picks 不要
 * 数字 点进去和agent页面应该类似可以preview 点击到pick 页面 可以看细节以及edit
 * share等」): the name, each community as a card (its three figures on one
 * line, the agent's line on why), the clients it has gone to as the Agent
 * tab's cards, and what can be done with it —
 *
 *   · from Send picks (`?from=draft`): "Use these picks" puts its
 *     communities, lines and name into the draft and goes back;
 *   · otherwise: "Send to a client" starts Send picks from it;
 *   · Edit: rename it, change a line, take a community out;
 *   · Delete: lists already sent keep working.
 */
import { PICKS_REASON_MAX, placesWords } from "@percho/shared/picks";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import {
	ActivityIndicator,
	Alert,
	Image,
	KeyboardAvoidingView,
	Platform,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PickRow } from "../../../../components/agent/PickRow";
import { Foot, ui } from "../../../../components/agent/picks/flow-ui";
import {
	type SavedDetail,
	deleteSavedPicks,
	getSavedPicks,
	splitPlaces,
	updateSavedPicks,
} from "../../../../lib/agent/api";
import { figuresLine } from "../../../../lib/agent/picks";
import { useAuthStore } from "../../../../state/auth";
import { fromSaved, usePicksDraft } from "../../../../state/picks-draft";
import { colors, radii } from "../../../../theme/tokens";
import { textStyles } from "../../../../theme/typography";

export default function SavedPicksScreen() {
	const insets = useSafeAreaInsets();
	const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
	const fromDraft = from === "draft";
	const userId = useAuthStore((s) => s.session?.user.id ?? null);
	const patchDraft = usePicksDraft((s) => s.patch);
	const resetDraft = usePicksDraft((s) => s.reset);
	const [saved, setSaved] = useState<SavedDetail | null>(null);
	const [failed, setFailed] = useState(false);
	const [editing, setEditing] = useState(false);
	const [name, setName] = useState("");
	const [reasons, setReasons] = useState<Record<string, string>>({});
	const [kept, setKept] = useState<string[]>([]);
	const [busy, setBusy] = useState(false);

	const take = useCallback((s: SavedDetail) => {
		setSaved(s);
		setName(s.name);
		setReasons(s.reasons);
		setKept(s.places.map((p) => p.id));
	}, []);

	useFocusEffect(
		useCallback(() => {
			if (!id) return;
			void getSavedPicks(id).then((r) => {
				if (r.ok) take(r.data.saved);
				else setFailed(true);
			});
		}, [id, take]),
	);

	/** Its communities, lines and name, as a draft takes them — on to the name. */
	const asDraft = (s: SavedDetail) =>
		fromSaved(s, Object.fromEntries(s.places.map((p) => [p.id, p])));

	const use = () => {
		if (!saved) return;
		patchDraft(userId, asDraft(saved));
		router.back();
	};
	const sendToClient = () => {
		if (!saved) return;
		// A new draft from these picks starts with who it is for.
		resetDraft(userId, { ...asDraft(saved), step: 1 });
		router.replace("/agent/picks/new");
	};

	const save = async () => {
		if (!saved) return;
		setBusy(true);
		const r = await updateSavedPicks(saved.id, {
			name: name.trim() || saved.name,
			// Cities apart from communities, as the server keeps them (phase916).
			...splitPlaces(
				saved.places.filter((p) => kept.includes(p.id)).map((p) => p.id),
				(pid) => saved.places.find((p) => p.id === pid),
			),
			reasons,
		});
		setBusy(false);
		if (!r.ok) {
			Alert.alert("Couldn’t save it", "Please try again.");
			return;
		}
		take(r.data.saved);
		setEditing(false);
	};

	const remove = () => {
		if (!saved) return;
		Alert.alert(
			"Delete these saved picks?",
			"Lists you already sent from them keep working.",
			[
				{ text: "Cancel", style: "cancel" },
				{
					text: "Delete",
					style: "destructive",
					onPress: async () => {
						const r = await deleteSavedPicks(saved.id);
						if (!r.ok) {
							Alert.alert("Couldn’t delete it", "Please try again.");
							return;
						}
						router.back();
					},
				},
			],
		);
	};

	return (
		<KeyboardAvoidingView
			style={styles.screen}
			behavior={Platform.OS === "ios" ? "padding" : undefined}
		>
			<View style={[styles.top, { paddingTop: insets.top + 4 }]}>
				<Pressable
					onPress={() => (editing ? setEditing(false) : router.back())}
					hitSlop={10}
					accessibilityRole="button"
				>
					<Text style={styles.side}>{editing ? "Cancel" : "‹ Back"}</Text>
				</Pressable>
				<Text style={styles.topTitle}>Saved picks</Text>
				<Pressable
					onPress={() => (editing ? void save() : setEditing(true))}
					hitSlop={10}
					disabled={!saved || busy}
					accessibilityRole="button"
				>
					<Text style={[styles.side, styles.right]}>
						{editing ? "Save" : "Edit"}
					</Text>
				</Pressable>
			</View>

			{!saved ? (
				<View style={styles.center}>
					{failed ? (
						<Text style={ui.rowSub}>Couldn’t open these picks.</Text>
					) : (
						<ActivityIndicator color={colors.ink3} />
					)}
				</View>
			) : (
				<ScrollView
					contentContainerStyle={[ui.body, { paddingBottom: 24 }]}
					keyboardShouldPersistTaps="handled"
				>
					{editing ? (
						<View style={[ui.field, styles.nameField]}>
							<TextInput
								style={[ui.fieldInput, styles.nameInput]}
								value={name}
								onChangeText={setName}
								multiline
								maxLength={120}
							/>
						</View>
					) : (
						<Text style={styles.name}>{saved.name}</Text>
					)}
					<Text style={ui.rowSub}>
						{placesWords(
							saved.places.filter((p) => p.kind !== "city").length,
							saved.places.filter((p) => p.kind === "city").length,
						)}
						{saved.sentTo > 0
							? ` · sent to ${saved.sentTo} ${saved.sentTo === 1 ? "client" : "clients"}`
							: ""}
					</Text>

					<Text style={ui.label}>COMMUNITIES</Text>
					{saved.places.map((p) => {
						const on = kept.includes(p.id);
						return (
							<View key={p.id} style={[styles.card, !on && styles.off]}>
								<Image source={{ uri: p.cover }} style={styles.cover} />
								<View style={styles.cardBody}>
									<View style={styles.cardHead}>
										<Text
											style={[ui.rowTitle, styles.cardName]}
											numberOfLines={1}
										>
											{p.name}
										</Text>
										{editing ? (
											<Pressable
												onPress={() =>
													setKept((k) =>
														on
															? k.length > 1
																? k.filter((x) => x !== p.id)
																: k
															: [...k, p.id],
													)
												}
												hitSlop={8}
												accessibilityRole="button"
											>
												<Text style={on ? styles.removeTxt : styles.addTxt}>
													{on ? "Remove" : "Put back"}
												</Text>
											</Pressable>
										) : null}
									</View>
									<Text style={ui.rowSub}>{p.place}</Text>
									<Text
										style={styles.figures}
										numberOfLines={1}
										adjustsFontSizeToFit
										minimumFontScale={0.7}
									>
										{figuresLine(p.price, p.facts)}
									</Text>
									{editing && on ? (
										<TextInput
											style={styles.reason}
											value={reasons[p.id] ?? ""}
											onChangeText={(t) =>
												setReasons((r) => ({ ...r, [p.id]: t }))
											}
											placeholder="A line on why you picked it"
											placeholderTextColor={colors.ink3}
											multiline
											maxLength={PICKS_REASON_MAX}
										/>
									) : saved.reasons[p.id] ? (
										<Text style={styles.reasonRead}>
											“{saved.reasons[p.id]}”
										</Text>
									) : null}
								</View>
							</View>
						);
					})}

					{!editing && saved.lists.length > 0 ? (
						<>
							<Text style={ui.label}>SENT TO</Text>
							{saved.lists.map((l) => (
								<PickRow key={l.id} pick={l} />
							))}
						</>
					) : null}

					{!editing ? (
						<Pressable
							onPress={remove}
							style={styles.deleteRow}
							accessibilityRole="button"
						>
							<Text style={styles.deleteTxt}>Delete saved picks</Text>
						</Pressable>
					) : null}
				</ScrollView>
			)}

			{saved && !editing ? (
				<Foot
					label={fromDraft ? "Use these picks" : "Send to a client"}
					onPress={fromDraft ? use : sendToClient}
					bottom={insets.bottom}
				/>
			) : null}
		</KeyboardAvoidingView>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	center: { flex: 1, alignItems: "center", justifyContent: "center" },
	top: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		paddingHorizontal: 20,
		paddingBottom: 8,
	},
	side: { ...textStyles.headline, color: colors.accent, minWidth: 64 },
	right: { textAlign: "right" },
	topTitle: { ...textStyles.headline, color: colors.ink },
	name: {
		...textStyles.title2,
		fontSize: 24,
		lineHeight: 29,
		color: colors.ink,
		marginTop: 8,
	},
	nameField: { marginTop: 8 },
	nameInput: { ...textStyles.title2, fontSize: 20, lineHeight: 26 },
	card: {
		flexDirection: "row",
		gap: 12,
		padding: 10,
		borderRadius: radii.tile + 2,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		marginBottom: 10,
	},
	off: { opacity: 0.45 },
	cover: {
		width: 76,
		height: 76,
		borderRadius: 11,
		backgroundColor: colors.surface2,
	},
	cardBody: { flex: 1, minWidth: 0 },
	cardHead: { flexDirection: "row", alignItems: "center", gap: 8 },
	cardName: { flex: 1, minWidth: 0 },
	removeTxt: { ...textStyles.footnote, fontWeight: "700", color: colors.neg },
	addTxt: { ...textStyles.footnote, fontWeight: "700", color: colors.accent },
	figures: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.ink,
		marginTop: 2,
	},
	reason: {
		...textStyles.footnote,
		fontSize: 14,
		color: colors.ink,
		backgroundColor: colors.surface2,
		borderRadius: 10,
		paddingHorizontal: 10,
		paddingTop: 8,
		paddingBottom: 8,
		marginTop: 6,
		minHeight: 38,
	},
	reasonRead: { ...textStyles.footnote, color: colors.ink, marginTop: 6 },
	deleteRow: { paddingVertical: 14, marginTop: 8 },
	deleteTxt: { ...textStyles.body, color: colors.neg },
});
