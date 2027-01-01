/**
 * Delete account (phase1161) — a row on Settings opens it.
 *
 * App Review 5.1.1(v) requires deletion in the app, so it stays; where it is
 * has moved three times. It was a line on the Account page under Sign out —
 * at the foot of the screen since phase684 (owner 2026-12-04: 「delete
 * account 距离sign out 太近了」), in red since phase935 (「下面的delete 变成
 * 红色」) — and an agent's Account page, their whole card since the same
 * phase, had grown longer than a screen: the foot of the screen was 32 pt
 * under the Sign out row again (owner 2026-12-23: 「delete那个红色的按钮和
 * signout 离得太近。。。 你去参照下别人是怎么做的」). Others keep it a plain row
 * that opens a page of its own, which says what goes and holds the button.
 * This is that page; the red is here and nowhere before it.
 *
 * What goes is what the account's row takes with it (`DELETE
 * /api/mobile/account`): saves, the feed's taste, reviews, messages with
 * agents and the photos and videos sent in them (phase1174) — and an agent's
 * card with their Spotlights' rows, which hang off it.
 * The button still asks once, as it did: nothing here can be taken back.
 */
import { router } from "expo-router";
import { useEffect } from "react";
import { Text as NativeText, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "../components/Text";
import { PageBar, PageTitle } from "../components/page-bar/PageBar";
import { deleteAccount } from "../lib/auth";
import { Alert } from "../lib/lang/alert";
import { useAgentStore } from "../state/agent";
import { useAuthStore } from "../state/auth";
import { colors, radii } from "../theme/tokens";
import { textStyles } from "../theme/typography";

export default function DeleteAccount() {
	const insets = useSafeAreaInsets();
	const session = useAuthStore((s) => s.session);
	const agentFor = useAgentStore((s) => s.userId);
	const agent = useAgentStore((s) => s.agent);

	// Deleted, or signed out from elsewhere: nothing left to show here.
	useEffect(() => {
		if (!session && router.canGoBack()) router.back();
	}, [session]);
	if (!session) return null;

	const isAgent = agentFor === session.user.id && agent !== null;

	const confirmDelete = () => {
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
		<View style={styles.screen}>
			<PageBar onBack={() => router.back()} />
			<View style={[styles.body, { paddingBottom: insets.bottom + 24 }]}>
				<PageTitle flush>Delete account</PageTitle>
				<Text style={[styles.say, styles.lead]}>
					Deleting your account permanently removes:
				</Text>
				<View style={styles.item}>
					<Text style={styles.say}>•</Text>
					<Text style={[styles.say, styles.itemWords]}>
						The places you saved
					</Text>
				</View>
				<View style={styles.item}>
					<Text style={styles.say}>•</Text>
					<Text style={[styles.say, styles.itemWords]}>
						Your preferences and reviews
					</Text>
				</View>
				<View style={styles.item}>
					<Text style={styles.say}>•</Text>
					<Text style={[styles.say, styles.itemWords]}>
						Your messages with agents, and the photos and videos you sent in
						them
					</Text>
				</View>
				{/* An agent's own line, in English as their screens are. */}
				{isAgent ? (
					<View style={styles.item}>
						<Text style={styles.say}>•</Text>
						<NativeText style={[styles.say, styles.itemWords]}>
							Your agent card and Spotlights
						</NativeText>
					</View>
				) : null}
				<Text style={[styles.say, styles.after]}>This cannot be undone.</Text>

				<Pressable
					style={({ pressed }) => [styles.cta, pressed && styles.down]}
					onPress={confirmDelete}
					accessibilityRole="button"
				>
					<Text style={styles.ctaTxt}>Delete account</Text>
				</Pressable>
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	body: { flex: 1, paddingHorizontal: 20 },
	say: { ...textStyles.body, lineHeight: 25, color: colors.ink },
	lead: { marginTop: 14, marginBottom: 6 },
	item: { flexDirection: "row", gap: 10, paddingLeft: 6 },
	itemWords: { flex: 1 },
	after: { marginTop: 6 },
	cta: {
		marginTop: 26,
		minHeight: 50,
		borderRadius: radii.pill,
		backgroundColor: colors.neg,
		alignItems: "center",
		justifyContent: "center",
	},
	ctaTxt: { ...textStyles.headline, color: colors.onCard },
	down: { opacity: 0.7 },
});
