/**
 * Changing a list already sent (phase894): its title and note, the line on
 * why each community was picked, and which communities stay in it. The link
 * stays the same, so the client sees the change the next time they open it.
 * New communities go in by sending new picks; a list keeps the conditions its
 * homes were counted by.
 */
import { PICKS_REASON_MAX } from "@percho/shared/picks";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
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
import { Foot, Tick, ui } from "../../../components/agent/picks/flow-ui";
import { PageBar, PageTitle } from "../../../components/page-bar/PageBar";
import {
	COLLAPSE_SCROLL_THROTTLE,
	usePageCollapse,
} from "../../../hooks/use-page-collapse";
import {
	type PickDetail,
	getPick,
	splitPlaces,
	updatePick,
} from "../../../lib/agent/api";
import { useAgentStore } from "../../../state/agent";
import { colors } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";

export default function EditPicksScreen() {
	const insets = useSafeAreaInsets();
	const { id } = useLocalSearchParams<{ id: string }>();
	const loadPicks = useAgentStore((s) => s.loadPicks);
	const [pick, setPick] = useState<PickDetail | null>(null);
	const [title, setTitle] = useState("");
	const [note, setNote] = useState("");
	const [reasons, setReasons] = useState<Record<string, string>>({});
	const [kept, setKept] = useState<string[]>([]);
	const [busy, setBusy] = useState(false);
	const { collapsed, onScroll, onTitleLayout } = usePageCollapse();

	useEffect(() => {
		if (!id) return;
		void getPick(id).then((r) => {
			if (!r.ok) {
				Alert.alert("Couldn’t open this list", "Please try again.");
				router.back();
				return;
			}
			const p = r.data.pick;
			setPick(p);
			setTitle(p.title);
			setNote(p.note ?? "");
			setReasons(p.reasons ?? {});
			setKept(p.places.map((x) => x.id));
		});
	}, [id]);

	const save = async () => {
		if (!pick) return;
		setBusy(true);
		const r = await updatePick(pick.id, {
			title: title.trim() || pick.title,
			note: note.trim() ? note : null,
			reasons,
			// Cities apart from communities, as the server keeps them (phase916).
			...splitPlaces(
				pick.places.filter((p) => kept.includes(p.id)).map((p) => p.id),
				(id) => pick.places.find((p) => p.id === id),
			),
		});
		setBusy(false);
		if (!r.ok) {
			Alert.alert("Couldn’t save it", "Please try again.");
			return;
		}
		void loadPicks();
		router.back();
	};

	return (
		<KeyboardAvoidingView
			style={styles.screen}
			behavior={Platform.OS === "ios" ? "padding" : undefined}
		>
			<PageBar
				onClose={() => router.back()}
				discLabel="Cancel"
				title={pick?.clientName ?? ""}
				collapsed={collapsed}
			/>
			{!pick ? (
				<ActivityIndicator style={styles.wait} color={colors.ink3} />
			) : (
				<ScrollView
					contentContainerStyle={ui.body}
					keyboardShouldPersistTaps="handled"
					onScroll={onScroll}
					scrollEventThrottle={COLLAPSE_SCROLL_THROTTLE}
				>
					<PageTitle flush onLayout={onTitleLayout}>
						{pick.clientName}
					</PageTitle>
					<View style={ui.field}>
						<Text style={ui.fieldLabel}>Title</Text>
						<TextInput
							style={ui.fieldInput}
							value={title}
							onChangeText={setTitle}
							multiline
							maxLength={120}
						/>
					</View>
					<View style={ui.field}>
						<Text style={ui.fieldLabel}>Note</Text>
						<TextInput
							style={[ui.fieldInput, styles.note]}
							value={note}
							onChangeText={setNote}
							multiline
							maxLength={1000}
						/>
					</View>
					<Text style={ui.label}>COMMUNITIES</Text>
					{pick.places.map((p, i) => {
						const on = kept.includes(p.id);
						return (
							<View
								key={p.id}
								style={[ui.row, styles.place, i === 0 && ui.rowFirst]}
							>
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
									accessibilityRole="checkbox"
									accessibilityState={{ checked: on }}
									accessibilityLabel={p.name}
								>
									<Tick on={on} />
								</Pressable>
								<Image
									source={{ uri: p.cover }}
									style={[ui.thumb, !on && styles.off]}
								/>
								<View style={ui.rowText}>
									<Text
										style={[ui.rowTitle, !on && styles.offTxt]}
										numberOfLines={1}
									>
										{p.name}
									</Text>
									{on ? (
										<TextInput
											style={styles.reason}
											value={reasons[p.id] ?? ""}
											onChangeText={(t) =>
												setReasons((r) => ({ ...r, [p.id]: t }))
											}
											placeholder="Why you picked it (optional)"
											placeholderTextColor={colors.ink3}
											multiline
											maxLength={PICKS_REASON_MAX}
										/>
									) : (
										<Text style={ui.rowSub}>Taken out of this list</Text>
									)}
								</View>
							</View>
						);
					})}
				</ScrollView>
			)}
			<Foot
				label="Save"
				onPress={save}
				busy={busy}
				disabled={!pick}
				bottom={insets.bottom}
			/>
		</KeyboardAvoidingView>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	wait: { marginTop: 40 },
	note: { minHeight: 150, textAlignVertical: "top" },
	place: { alignItems: "flex-start" },
	off: { opacity: 0.4 },
	offTxt: { color: colors.ink3 },
	reason: {
		...textStyles.footnote,
		color: colors.ink,
		backgroundColor: colors.surface2,
		borderRadius: 9,
		paddingHorizontal: 10,
		paddingTop: 7,
		paddingBottom: 7,
		marginTop: 5,
		minHeight: 34,
	},
});
