/**
 * Settings (phase1161) — opened from the You tab's one row, by anyone.
 *
 * Owner, 2026-12-23, on a card of switches on the You tab and a "Settings"
 * group behind the account's picture: 「这里的setting和you tab里的有啥不一样？
 * 能合并吗」, 「好」 to one page (`/demos/you-tab-v5`), then on its three
 * cards of which one was named: 「settings页面里的分区是什么意思？有些没有sub
 * section name」 — two groups, both named (`/demos/you-tab-v6`, 「好」):
 *
 *   · Account — signed in: an agent's Personal Voice (2026-12-10: 「personal
 *     voice放到setting里面」) or, for an account that is not one, "Claim
 *     agent profile" (「claim agent」 for "I'm an agent"; `/agent/join`);
 *     then "Change password" and "Delete account", always the last two and
 *     together (`lib/you/account-rows.ts`). At the page's foot, "Sign out" as
 *     a button of its own with the sign-in email under it (phase940: 「把email
 *     放到signout下面一行」).
 *   · General — the app's own, signed in or not: Sound, Subtitles (plain
 *     words, no line under either switch — phase1085), Language (phase1123),
 *     and "Reset preferences", a row to its own page (「这个能藏的深一点吗」;
 *     it was the last row, in red, of the You tab's preferences).
 *
 * Account stands first since phase1607 (owner, 2026-12-31, on the switches and
 * the language: 「不用放那么靠上，就放到靠下的位置」): the app opens in the phone's
 * own language and the film has its subtitles' button, so General is seldom
 * needed.
 *
 * Nothing here is red. "Delete account" is a row like the others and opens
 * its own page, where the red button is: it was red text 32 pt under the Sign
 * out row of an agent's Account page (owner: 「delete那个红色的按钮和signout
 * 离得太近」 — phase684 had set it at the foot of the screen, and an agent's
 * page had since grown longer than one).
 *
 * The Personal Voice row is the agent's own and stays English, as their
 * screens do.
 */
import { LANG_NAMES } from "@percho/shared/lang";
import { router } from "expo-router";
import { useState } from "react";
import {
	Text as NativeText,
	Pressable,
	ScrollView,
	StyleSheet,
	Switch,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "../components/Text";
import { PageBar, PageTitle } from "../components/page-bar/PageBar";
import { LanguageSheet } from "../components/you/LanguageSheet";
import {
	COLLAPSE_SCROLL_THROTTLE,
	usePageCollapse,
} from "../hooks/use-page-collapse";
import { signOut } from "../lib/auth";
import { type AccountRow, accountRows } from "../lib/you/account-rows";
import { useAgentStore } from "../state/agent";
import { useAuthStore } from "../state/auth";
import { useLangStore } from "../state/lang";
import { useSoundStore } from "../state/sound";
import { useSubtitlesStore } from "../state/subtitles";
import { colors, radii } from "../theme/tokens";
import { textStyles } from "../theme/typography";

/** Where each row of the Account group goes. */
const ROW_PATH = {
	voice: "/agent/voice",
	claim: "/agent/join",
	password: "/set-password",
	delete: "/delete-account",
} as const satisfies Record<AccountRow, string>;

export default function Settings() {
	const insets = useSafeAreaInsets();
	const { collapsed, onScroll, onTitleLayout } = usePageCollapse();

	const soundOn = useSoundStore((s) => s.soundOn);
	const toggleSound = useSoundStore((s) => s.toggle);
	const subtitlesOn = useSubtitlesStore((s) => s.subtitlesOn);
	const setSubtitlesOn = useSubtitlesStore((s) => s.setSubtitlesOn);
	const lang = useLangStore((s) => s.lang);
	const [languageOpen, setLanguageOpen] = useState(false);

	const session = useAuthStore((s) => s.session);
	const agentKnown = useAgentStore((s) => s.known);
	const agentFor = useAgentStore((s) => s.userId);
	const agent = useAgentStore((s) => s.agent);
	const email = session?.user.email ?? null;
	const own = session ? agentFor === session.user.id : false;
	const rows = accountRows({
		agent: own && agentKnown ? agent !== null : null,
		hasEmail: email !== null,
	});

	return (
		<View style={styles.screen}>
			<PageBar
				onBack={() => router.back()}
				title="Settings"
				collapsed={collapsed}
			/>
			<ScrollView
				contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
				onScroll={onScroll}
				scrollEventThrottle={COLLAPSE_SCROLL_THROTTLE}
			>
				<PageTitle onLayout={onTitleLayout}>Settings</PageTitle>
				<View style={styles.body}>
					{session ? (
						<>
							<Text style={[styles.sectionHead, styles.firstHead]}>
								Account
							</Text>
							<View style={styles.card}>
								{rows.map((row, i) => (
									<Pressable
										key={row}
										style={[styles.row, i === 0 && styles.rowFirst]}
										onPress={() => router.push(ROW_PATH[row])}
										accessibilityRole="button"
									>
										{row === "voice" ? (
											<>
												<NativeText style={styles.rowLabel}>
													Personal Voice
												</NativeText>
												<NativeText style={styles.voiceRecord}>
													{agent?.hasVoice ? (
														<NativeText style={styles.voiceReady}>
															Ready ·{" "}
														</NativeText>
													) : null}
													{agent?.hasVoice ? "Re-record ›" : "Record ›"}
												</NativeText>
											</>
										) : (
											<>
												{row === "claim" ? (
													<Text style={styles.rowLabel}>
														Claim agent profile
													</Text>
												) : row === "password" ? (
													<Text style={styles.rowLabel}>Change password</Text>
												) : (
													<Text style={styles.rowLabel}>Delete account</Text>
												)}
												<Text style={styles.chevron}>›</Text>
											</>
										)}
									</Pressable>
								))}
							</View>
						</>
					) : null}

					<Text style={[styles.sectionHead, !session && styles.firstHead]}>
						General
					</Text>
					<View style={styles.card}>
						<View style={[styles.row, styles.rowFirst]}>
							<Text style={styles.rowLabel}>Sound</Text>
							<Switch
								value={soundOn}
								onValueChange={toggleSound}
								trackColor={{ true: colors.pos }}
							/>
						</View>
						{/* Films' subtitles (phase990): on unless turned off here. */}
						<View style={styles.row}>
							<Text style={styles.rowLabel}>Subtitles</Text>
							<Switch
								value={subtitlesOn}
								onValueChange={setSubtitlesOn}
								trackColor={{ true: colors.pos }}
								accessibilityLabel="Subtitles"
							/>
						</View>
						{/* The word is written in English too, so the row is found again
						    from a language chosen by mistake (phase1123). */}
						<Pressable
							style={styles.row}
							onPress={() => setLanguageOpen(true)}
							accessibilityRole="button"
						>
							<View style={styles.rowWords}>
								<Text style={styles.rowLabel}>Language</Text>
								{lang !== "en" && (
									<NativeText style={styles.rowLabel}> · Language</NativeText>
								)}
							</View>
							<View style={styles.rowEnd}>
								<NativeText style={styles.rowValue}>
									{LANG_NAMES[lang]}
								</NativeText>
								<Text style={styles.chevron}>›</Text>
							</View>
						</Pressable>
						<Pressable
							style={styles.row}
							onPress={() => router.push("/reset-preferences")}
							accessibilityRole="button"
						>
							<Text style={styles.rowLabel}>Reset preferences</Text>
							<Text style={styles.chevron}>›</Text>
						</Pressable>
					</View>

					{session ? (
						<>
							<Pressable
								style={({ pressed }) => [styles.out, pressed && styles.down]}
								onPress={() => void signOut()}
								accessibilityRole="button"
							>
								<Text style={styles.outTxt}>Sign out</Text>
							</Pressable>
							{email ? (
								<NativeText style={styles.mail} numberOfLines={1}>
									{email}
								</NativeText>
							) : null}
						</>
					) : null}
				</View>
			</ScrollView>

			<LanguageSheet
				visible={languageOpen}
				onClose={() => setLanguageOpen(false)}
			/>
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	body: { paddingHorizontal: 20 },
	/** A group's head — the app's one style for it (phase940). */
	sectionHead: {
		...textStyles.sectionHead,
		color: colors.ink,
		marginTop: 26,
		marginBottom: 10,
	},
	/** Under the page's title, which brings its own air. */
	firstHead: { marginTop: 18 },
	/** White on white is 1:1 — the hairline is what makes this a card. */
	card: {
		backgroundColor: colors.surface,
		borderRadius: radii.tile,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		paddingHorizontal: 14,
		paddingVertical: 6,
	},
	/** A grouped-list row: label left, control or chevron right. */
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
	rowWords: { flexDirection: "row" },
	/** A row's right end: what is set, in grey, then the ›. */
	rowEnd: {
		flexShrink: 1,
		flexDirection: "row",
		alignItems: "center",
		gap: 6,
		marginLeft: 12,
	},
	rowValue: { ...textStyles.footnote, flexShrink: 1, color: colors.ink2 },
	chevron: { fontSize: 26, lineHeight: 28, color: colors.ink3 },
	voiceReady: { ...textStyles.body, color: colors.pos, fontWeight: "600" },
	voiceRecord: { ...textStyles.body, color: colors.accent, fontWeight: "600" },
	/** Apart from the rows above it: a button, not one more of them. */
	out: {
		marginTop: 36,
		minHeight: 50,
		borderRadius: radii.pill,
		backgroundColor: colors.surface2,
		alignItems: "center",
		justifyContent: "center",
	},
	outTxt: { ...textStyles.headline, color: colors.ink },
	down: { opacity: 0.7 },
	mail: {
		...textStyles.footnote,
		color: colors.ink3,
		textAlign: "center",
		marginTop: 10,
	},
});
