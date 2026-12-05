/**
 * Account (phase670) — opened from the picture at the top right of the You
 * tab: an agent's photo, else an initial (phase674; owner 2026-12-04, on a
 * bare "R" there: 「不清楚是account管理 应该和第一行的qiao kw的信息合并过去」,
 * then 「我的意思是都放到右上角」). `/demos/you-tab-v3`: 「可以」, and
 * 「放进account里」 for "I'm an agent".
 *
 * An agent's page leads with their card — photo, name, brokerage — then
 * "Agent card" (`/agent/join`, where the photo changes too) and Personal
 * Voice: the two rows that sat at the top of the tab until phase674. The
 * card at the top opens the same editor (phase675; owner: 「点击图片应该可以
 * 换照片和基本信息」, and 「去掉edit 就叫agentcard」 for the row).
 *
 * Until then the account was the You tab's ACCOUNT section — the email
 * beside the heading, Change password, I'm an agent, Sign out — and Delete
 * account was a footer link. All of it is here now, so the tab keeps two
 * headings.
 *   · Change password: email accounts only. An Apple account has no
 *     password — Apple IS the credential.
 *   · I'm an agent: any signed-in account that is not an agent yet.
 *   · Delete account: App Review 5.1.1(v) requires it in-app, so it stays.
 *     It sits at the foot of the screen in grey, far from Sign out (phase684;
 *     owner 2026-12-04: 「delete account 距离sign out 太近了」); red is the
 *     confirm's Delete only.
 *
 * Signed out there is nothing to show: the You tab's first row says "Sign
 * in" and goes to `/auth` instead, so this screen only goes back.
 */
import { router } from "expo-router";
import { useEffect } from "react";
import { Alert, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { deleteAccount, signOut } from "../lib/auth";
import { accountInitial, nameInitials } from "../lib/you/initial";
import { useAgentStore } from "../state/agent";
import { useAuthStore } from "../state/auth";
import { colors, radii } from "../theme/tokens";
import { textStyles } from "../theme/typography";

export default function Account() {
	const insets = useSafeAreaInsets();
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
		<View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
			<View style={styles.bar}>
				<Pressable
					onPress={() => router.back()}
					hitSlop={8}
					accessibilityRole="button"
				>
					<Text style={styles.back}>‹ You</Text>
				</Pressable>
			</View>
			<View style={styles.body}>
				<Text style={styles.title}>Account</Text>

				<Pressable
					style={styles.ident}
					disabled={!card}
					onPress={() => router.push("/agent/join")}
					accessibilityRole={card ? "button" : undefined}
					accessibilityLabel={
						card ? "Change your photo and details" : undefined
					}
				>
					{card?.photoUrl ? (
						<Image source={{ uri: card.photoUrl }} style={styles.initial} />
					) : (
						<View style={styles.initial}>
							<Text style={styles.initialTxt}>
								{card ? nameInitials(card.name) : accountInitial(email)}
							</Text>
						</View>
					)}
					<View style={styles.identText}>
						<Text style={styles.email} numberOfLines={1}>
							{card ? card.name : (email ?? "Apple ID")}
						</Text>
						{card?.brokerage ? (
							<Text style={styles.how} numberOfLines={1}>
								{card.brokerage}
							</Text>
						) : null}
						<Text style={styles.how} numberOfLines={1}>
							{card && email
								? email
								: email
									? "Signed in with email"
									: "Signed in with Apple"}
						</Text>
					</View>
					{card ? <Text style={styles.chevron}>›</Text> : null}
				</Pressable>

				<View style={styles.card}>
					{[
						card
							? {
									label: "Agent card",
									onPress: () => router.push("/agent/join"),
									chevron: true,
								}
							: null,
						// The voice is the agent's, recorded once, and every Spotlight
						// narrates in it (owner 2026-11-29: 「这个每个用户只用做一次
						// 而不是每个spotlight都做」). "Ready" alone read as a status,
						// not something to tap (「不清楚能不能改」).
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
				style={[styles.deleteBox, { marginBottom: insets.bottom + 20 }]}
			>
				<Text style={styles.delete}>Delete account</Text>
			</Pressable>
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	bar: {
		height: 44,
		flexDirection: "row",
		alignItems: "center",
		paddingHorizontal: 20,
	},
	back: { ...textStyles.headline, color: colors.accent },
	body: { paddingHorizontal: 20 },
	title: { ...textStyles.title1, color: colors.ink, marginTop: 4 },
	ident: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		marginTop: 18,
		marginBottom: 18,
	},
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
	rowLabel: { ...textStyles.body, color: colors.ink },
	chevron: { ...textStyles.body, color: colors.ink3 },
	/** `marginTop: "auto"` puts it at the foot of the screen. */
	deleteBox: { alignSelf: "center", marginTop: "auto" },
	delete: { ...textStyles.footnote, color: colors.ink3 },
	voiceReady: { ...textStyles.body, color: colors.pos, fontWeight: "600" },
	voiceRecord: { ...textStyles.body, color: colors.accent, fontWeight: "600" },
});
