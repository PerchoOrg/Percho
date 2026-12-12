/**
 * Account (phase670) — opened from the picture at the top right of the You
 * tab: an agent's photo, else an initial (phase674; owner 2026-12-04, on a
 * bare "R" there: 「不清楚是account管理 应该和第一行的qiao kw的信息合并过去」,
 * then 「我的意思是都放到右上角」). `/demos/you-tab-v3`: 「可以」, and
 * 「放进account里」 for "I'm an agent".
 *
 * An agent's page IS their card (phase935; owner 2026-12-10: 「如果是agent
 * 直接显示agent card的内容不要再加一层 包括personal voice 这里只留账号相关
 * 的」): the photo and the fields (`components/agent/AgentCardForm.tsx`).
 * Until then the card was a header row that opened
 * `/agent/join`, with "Agent card" and "Personal Voice" rows beside the
 * account's own (phase674–675). The card saves itself as it is typed
 * (phase940; owner: 「不要有save button 默认自动保存」).
 *
 * Under it, "Settings" (phase942; owner: 「下面subtitle 的account 改成
 * settings personal voice放到setting里面」 — the head read "Account" and
 * Personal Voice was a card of its own between the two):
 *   · Personal Voice: an agent's. The voice is the agent's, recorded once,
 *     and every Spotlight narrates in it (owner 2026-11-29: 「这个每个用户
 *     只用做一次 而不是每个spotlight都做」). "Ready" alone read as a status,
 *     not something to tap (「不清楚能不能改」).
 *   · Change password: email accounts only. An Apple account has no
 *     password — Apple IS the credential.
 *   · I'm an agent: any signed-in account that is not an agent yet.
 *   · Subtitles (phase990): the narrator's words on city and community
 *     films, on unless turned off here. Signed out, this page cannot be
 *     reached and they stay on.
 *   · Sign out, with the sign-in email on the line under it (phase940;
 *     owner: 「把email 放到signout下面一行删掉signed in with email」 — it
 *     was a block at the top, the email over "Signed in with email/Apple").
 *   · Delete account: App Review 5.1.1(v) requires it in-app, so it stays.
 *     It sits at the foot of the screen, far from Sign out (phase684; owner
 *     2026-12-04: 「delete account 距离sign out 太近了」), in red since
 *     phase935 (「下面的delete 变成红色」; grey until then).
 *
 * Signed out there is nothing to show: the You tab's first row says "Sign
 * in" and goes to `/auth` instead, so this screen only goes back.
 */
import { router } from "expo-router";
import { useEffect } from "react";
import {
	Alert,
	KeyboardAvoidingView,
	Platform,
	Pressable,
	ScrollView,
	StyleSheet,
	Switch,
	Text,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AgentCardForm } from "../components/agent/AgentCardForm";
import { PageBar, PageTitle } from "../components/page-bar/PageBar";
import {
	COLLAPSE_SCROLL_THROTTLE,
	usePageCollapse,
} from "../hooks/use-page-collapse";
import { deleteAccount, signOut } from "../lib/auth";
import { useAgentStore } from "../state/agent";
import { useAuthStore } from "../state/auth";
import { useSubtitlesStore } from "../state/subtitles";
import { colors, radii } from "../theme/tokens";
import { textStyles } from "../theme/typography";

export default function Account() {
	const insets = useSafeAreaInsets();
	const { collapsed, onScroll, onTitleLayout } = usePageCollapse();
	const session = useAuthStore((s) => s.session);
	const agentKnown = useAgentStore((s) => s.known);
	const agentFor = useAgentStore((s) => s.userId);
	const agent = useAgentStore((s) => s.agent);
	const subtitlesOn = useSubtitlesStore((s) => s.subtitlesOn);
	const setSubtitlesOn = useSubtitlesStore((s) => s.setSubtitlesOn);

	// Signing out or deleting leaves nothing to show here.
	useEffect(() => {
		if (!session && router.canGoBack()) router.back();
	}, [session]);
	if (!session) return null;

	const email = session.user.email ?? null;
	const own = agentFor === session.user.id;
	const notAgentYet = own && agentKnown && agent === null;
	const card = own ? agent : null;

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
		<KeyboardAvoidingView
			style={styles.screen}
			behavior={Platform.OS === "ios" ? "padding" : undefined}
		>
			<PageBar
				onBack={() => router.back()}
				title="Account"
				collapsed={collapsed}
			/>
			<ScrollView
				contentContainerStyle={[
					styles.scroll,
					{ paddingBottom: insets.bottom + 20 },
				]}
				keyboardShouldPersistTaps="handled"
				onScroll={onScroll}
				scrollEventThrottle={COLLAPSE_SCROLL_THROTTLE}
			>
				<PageTitle onLayout={onTitleLayout}>Account</PageTitle>
				<View style={styles.body}>
					{card ? (
						<>
							<AgentCardForm />
							<Text style={styles.sectionHead}>Settings</Text>
						</>
					) : null}

					<View style={[styles.card, !card && styles.cardTop]}>
						{[
							card
								? {
										label: "Personal Voice",
										onPress: () => router.push("/agent/voice"),
										chevron: false,
										right: (
											<Text style={styles.voiceRecord}>
												{card.hasVoice ? (
													<Text style={styles.voiceReady}>Ready · </Text>
												) : null}
												{card.hasVoice ? "Re-record ›" : "Record ›"}
											</Text>
										),
									}
								: null,
							email
								? {
										label: "Change password",
										onPress: () => router.push("/set-password"),
										chevron: false,
									}
								: null,
							notAgentYet
								? {
										label: "I’m an agent",
										onPress: () => router.push("/agent/join"),
										chevron: true,
									}
								: null,
							{
								label: "Subtitles",
								sub: "The narrator's words on tours",
								onPress: () => setSubtitlesOn(!subtitlesOn),
								chevron: false,
								right: (
									<Switch
										value={subtitlesOn}
										onValueChange={setSubtitlesOn}
										trackColor={{ true: colors.accent }}
										accessibilityLabel="Subtitles"
									/>
								),
							},
							{
								label: "Sign out",
								sub: email,
								onPress: () => void signOut(),
								chevron: false,
							},
						]
							.filter((r) => r !== null)
							.map((r, i) => (
								<Pressable
									key={r.label}
									style={[styles.row, i === 0 && styles.rowFirst]}
									onPress={r.onPress}
									accessibilityRole="button"
								>
									<View>
										<Text style={styles.rowLabel}>{r.label}</Text>
										{"sub" in r && r.sub ? (
											<Text style={styles.rowSub} numberOfLines={1}>
												{r.sub}
											</Text>
										) : null}
									</View>
									{"right" in r ? r.right : null}
									{r.chevron ? <Text style={styles.chevron}>›</Text> : null}
								</Pressable>
							))}
					</View>
				</View>

				<Pressable
					onPress={confirmDelete}
					accessibilityRole="button"
					hitSlop={8}
					style={styles.deleteBox}
				>
					<Text style={styles.delete}>Delete account</Text>
				</Pressable>
			</ScrollView>
		</KeyboardAvoidingView>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	/** Grows to the screen so the delete can sit at its foot. */
	scroll: { flexGrow: 1 },
	body: { paddingHorizontal: 20 },
	card: {
		backgroundColor: colors.surface,
		borderRadius: radii.tile,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		paddingHorizontal: 14,
		paddingVertical: 6,
	},
	/** Under the page title, with no card of the agent's above it. */
	cardTop: { marginTop: 18 },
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
	sectionHead: {
		...textStyles.sectionHead,
		color: colors.ink,
		marginTop: 26,
		marginBottom: 10,
	},
	rowLabel: { ...textStyles.body, color: colors.ink },
	rowSub: { ...textStyles.footnote, color: colors.ink3, marginTop: 1 },
	chevron: { ...textStyles.body, color: colors.ink3 },
	/** `marginTop: "auto"` puts it at the foot of the screen. */
	deleteBox: { alignSelf: "center", marginTop: "auto", paddingTop: 32 },
	delete: { ...textStyles.footnote, color: colors.neg },
	voiceReady: { ...textStyles.body, color: colors.pos, fontWeight: "600" },
	voiceRecord: { ...textStyles.body, color: colors.accent, fontWeight: "600" },
});
