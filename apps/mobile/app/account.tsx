/**
 * Account (phase670) — opened from the picture at the top right of the You
 * tab: an agent's photo, else an initial (phase674; owner 2026-12-04, on a
 * bare "R" there: 「不清楚是account管理 应该和第一行的qiao kw的信息合并过去」,
 * then 「我的意思是都放到右上角」). `/demos/you-tab-v3`: 「可以」, and
 * 「放进account里」 for "I'm an agent".
 *
 * An agent's page IS their card (phase935; owner 2026-12-10: 「如果是agent
 * 直接显示agent card的内容不要再加一层 包括personal voice 这里只留账号相关
 * 的」): the photo, the fields and Save (`components/agent/AgentCardForm.tsx`),
 * then Personal Voice. Until then the card was a header row that opened
 * `/agent/join`, with "Agent card" and "Personal Voice" rows beside the
 * account's own (phase674–675).
 *
 * Under it, the account and nothing else: how they signed in, then
 *   · Change password: email accounts only. An Apple account has no
 *     password — Apple IS the credential.
 *   · I'm an agent: any signed-in account that is not an agent yet.
 *   · Sign out.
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
import { accountInitial } from "../lib/you/initial";
import { useAgentStore } from "../state/agent";
import { useAuthStore } from "../state/auth";
import { colors, radii } from "../theme/tokens";
import { textStyles } from "../theme/typography";

export default function Account() {
	const insets = useSafeAreaInsets();
	const { collapsed, onScroll, onTitleLayout } = usePageCollapse();
	const session = useAuthStore((s) => s.session);
	const agentKnown = useAgentStore((s) => s.known);
	const agentFor = useAgentStore((s) => s.userId);
	const agent = useAgentStore((s) => s.agent);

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
							<AgentCardForm cta="Save" />
							{/* The voice is the agent's, recorded once, and every Spotlight
							    narrates in it (owner 2026-11-29: 「这个每个用户只用做一次
							    而不是每个spotlight都做」). "Ready" alone read as a status,
							    not something to tap (「不清楚能不能改」). */}
							<View style={[styles.card, styles.voiceCard]}>
								<Pressable
									style={[styles.row, styles.rowFirst]}
									onPress={() => router.push("/agent/voice")}
									accessibilityRole="button"
								>
									<Text style={styles.rowLabel}>Personal Voice</Text>
									<Text style={styles.voiceRecord}>
										{card.hasVoice ? (
											<Text style={styles.voiceReady}>Ready · </Text>
										) : null}
										{card.hasVoice ? "Re-record ›" : "Record ›"}
									</Text>
								</Pressable>
							</View>
							<Text style={styles.sectionHead}>ACCOUNT</Text>
						</>
					) : null}

					<View style={[styles.ident, card && styles.identAgent]}>
						{card ? null : (
							<View style={styles.initial}>
								<Text style={styles.initialTxt}>{accountInitial(email)}</Text>
							</View>
						)}
						<View style={styles.identText}>
							<Text style={styles.email} numberOfLines={1}>
								{email ?? "Apple ID"}
							</Text>
							<Text style={styles.how} numberOfLines={1}>
								{email ? "Signed in with email" : "Signed in with Apple"}
							</Text>
						</View>
					</View>

					<View style={styles.card}>
						{[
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
								label: "Sign out",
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
									<Text style={styles.rowLabel}>{r.label}</Text>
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
	ident: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		marginTop: 18,
		marginBottom: 18,
	},
	/** An agent's: the card's photo is above, so just the sign-in. */
	identAgent: { marginTop: 0, marginBottom: 12, paddingHorizontal: 4 },
	initial: {
		width: 48,
		height: 48,
		borderRadius: 24,
		backgroundColor: colors.surface2,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		alignItems: "center",
		justifyContent: "center",
	},
	initialTxt: { ...textStyles.headline, fontSize: 19, color: colors.ink },
	identText: { flex: 1 },
	email: { ...textStyles.headline, color: colors.ink },
	how: { ...textStyles.footnote, color: colors.ink3, marginTop: 2 },
	card: {
		backgroundColor: colors.surface,
		borderRadius: radii.tile,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		paddingHorizontal: 14,
		paddingVertical: 6,
	},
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
	voiceCard: { marginTop: 22 },
	sectionHead: {
		...textStyles.caption,
		color: colors.ink2,
		marginTop: 26,
		marginBottom: 8,
	},
	rowLabel: { ...textStyles.body, color: colors.ink },
	chevron: { ...textStyles.body, color: colors.ink3 },
	/** `marginTop: "auto"` puts it at the foot of the screen. */
	deleteBox: { alignSelf: "center", marginTop: "auto", paddingTop: 32 },
	delete: { ...textStyles.footnote, color: colors.neg },
	voiceReady: { ...textStyles.body, color: colors.pos, fontWeight: "600" },
	voiceRecord: { ...textStyles.body, color: colors.accent, fontWeight: "600" },
});
