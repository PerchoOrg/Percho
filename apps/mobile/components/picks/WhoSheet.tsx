/**
 * Who is answering (phase1636), as the web page asks it
 * (`apps/web/app/p/[code]/WhoSheet.tsx`). Owner, 2026-12-31: 「每个人可以去自己打开
 * 之后，可以去自己去 claim 自己的名字，然后开始对接上」 — on a link for several, the
 * names the agent typed; on one client's link that somebody has answered on
 * already, whether this is them. Anybody else types their name and has a list
 * of their own.
 *
 * It can be passed by: looking asks nothing. The first answer asks again; on a
 * link for anyone, with no names on it, that is the one time it asks.
 */
import { useState } from "react";
import {
	KeyboardAvoidingView,
	Modal,
	Text as NativeText,
	Platform,
	Pressable,
	ScrollView,
	StyleSheet,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { PickWho } from "../../lib/you/agent-picks";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text, TextInput } from "../Text";

type Name = PickWho["names"][number];
export type SayWho = { id: string } | { name: string };

/**
 * Who the page takes them for, under the letter (phase1643). Owner, 2026-12-31,
 * first to open a list for one client: 「我打开这个网页链接这个页面我也没法认证自己是不是…？」
 * Asked until they say or answer, in no one's way; from then on it is a line.
 */
export function AsWho({
	name,
	asks,
	onYes,
	onOther,
}: {
	name: string;
	asks: boolean;
	onYes: () => Promise<void>;
	onOther: () => void;
}) {
	const [sending, setSending] = useState(false);
	if (!asks)
		return (
			<View style={styles.asLine}>
				<Text style={styles.asText}>{`You’re answering as ${name}.`}</Text>
				<Pressable onPress={onOther} hitSlop={12} accessibilityRole="button">
					<Text style={styles.asOther}>Not you?</Text>
				</Pressable>
			</View>
		);
	return (
		<View style={styles.asCard}>
			<Text style={styles.asTitle}>{`Are you ${name}?`}</Text>
			<View style={styles.asRow}>
				<Pressable
					style={[styles.asBtn, styles.asYes]}
					disabled={sending}
					onPress={() => {
						setSending(true);
						void onYes().finally(() => setSending(false));
					}}
					accessibilityRole="button"
				>
					<Text style={styles.asYesTxt}>{`Yes, I’m ${name}`}</Text>
				</Pressable>
				<Pressable
					style={styles.asBtn}
					disabled={sending}
					onPress={onOther}
					accessibilityRole="button"
				>
					<Text style={styles.asNoTxt}>Someone else</Text>
				</Pressable>
			</View>
		</View>
	);
}

export function WhoSheet({
	names,
	onSay,
	onClose,
}: {
	names: readonly Name[];
	onSay: (say: SayWho) => Promise<"ok" | "taken" | "failed">;
	onClose: () => void;
}) {
	const insets = useSafeAreaInsets();
	const only = names.length === 1 ? names[0] : undefined;
	const [typing, setTyping] = useState(names.length === 0);
	/** A name somebody has answered under: asked once more, so nobody answers over another. */
	const [again, setAgain] = useState<Name | null>(null);
	const [name, setName] = useState("");
	const [state, setState] = useState<"idle" | "sending" | "taken" | "failed">(
		"idle",
	);
	const sending = state === "sending";
	const say = async (what: SayWho) => {
		setState("sending");
		const came = await onSay(what);
		if (came !== "ok") setState(came);
	};
	const pick = (n: Name) => {
		// On one client's own link the question is that already.
		if (n.taken === "no" || only) void say({ id: n.id });
		else setAgain(n);
	};
	const typed = name.trim();
	return (
		<Modal visible transparent animationType="fade" onRequestClose={onClose}>
			<KeyboardAvoidingView
				style={styles.fill}
				behavior={Platform.OS === "ios" ? "padding" : "height"}
			>
				<View style={styles.sheet} accessibilityViewIsModal>
					<ScrollView
						contentContainerStyle={{
							padding: 20,
							paddingBottom: insets.bottom + 12,
						}}
						keyboardShouldPersistTaps="handled"
						bounces={false}
					>
						<Text style={styles.title}>
							{again
								? `${again.name} has opened this list before. Are you ${again.name} on another device?`
								: only && !typing
									? `Are you ${only.name}?`
									: "Who’s looking?"}
						</Text>
						{again ? (
							<View style={styles.rows}>
								<Row
									line={`Yes, I’m ${again.name}`}
									first
									off={sending}
									onPress={() => void say({ id: again.id })}
								/>
								<Row line="No" off={sending} onPress={() => setAgain(null)} />
							</View>
						) : (
							<>
								<Text style={styles.line}>
									Say who you are, so everyone on this list knows who picked
									what.
								</Text>
								<View style={styles.rows}>
									{typing && names.length > 0
										? null
										: names.map((n) => (
												<Row
													key={n.id}
													{...(only
														? { line: `Yes, I’m ${n.name}` }
														: { name: n.name })}
													off={sending}
													onPress={() => pick(n)}
												/>
											))}
									{typing ? (
										<>
											<TextInput
												style={styles.input}
												value={name}
												onChangeText={setName}
												placeholder="Your name"
												placeholderTextColor={colors.ink3}
												textContentType="name"
												autoComplete="name"
												maxLength={80}
												returnKeyType="done"
												onSubmitEditing={() => {
													if (typed && !sending) void say({ name: typed });
												}}
												autoFocus={names.length > 0}
											/>
											<Row
												line="Continue"
												first
												off={sending || !typed}
												onPress={() => void say({ name: typed })}
											/>
										</>
									) : (
										<Row
											line="Someone else"
											off={sending}
											onPress={() => setTyping(true)}
										/>
									)}
								</View>
								<Pressable
									style={styles.looking}
									onPress={onClose}
									accessibilityRole="button"
								>
									<Text style={styles.lookingTxt}>
										{names.length === 0 ? "Not now" : "Just looking"}
									</Text>
								</Pressable>
							</>
						)}
						{state === "taken" || state === "failed" ? (
							<Text style={styles.failed}>
								{state === "taken"
									? "That name is connected to another account."
									: "That didn’t go through. Please try again."}
							</Text>
						) : null}
					</ScrollView>
				</View>
			</KeyboardAvoidingView>
		</Modal>
	);
}

function Row({
	line,
	name,
	first = false,
	off,
	onPress,
}: {
	/** The app's own words. */
	line?: string;
	/** A person's name, as the agent typed it. */
	name?: string;
	/** The green one. */
	first?: boolean;
	off: boolean;
	onPress: () => void;
}) {
	const txt = [styles.rowTxt, first && styles.firstTxt];
	return (
		<Pressable
			style={[styles.row, first && styles.first, off && styles.off]}
			onPress={onPress}
			disabled={off}
			accessibilityRole="button"
		>
			{name === undefined ? (
				<Text style={txt}>{line}</Text>
			) : (
				<NativeText style={txt}>{name}</NativeText>
			)}
		</Pressable>
	);
}

const styles = StyleSheet.create({
	fill: {
		flex: 1,
		justifyContent: "flex-end",
		backgroundColor: colors.scrim,
	},
	sheet: {
		maxHeight: "88%",
		backgroundColor: colors.surface,
		borderTopLeftRadius: radii.sheet,
		borderTopRightRadius: radii.sheet,
	},
	asLine: {
		flexDirection: "row",
		flexWrap: "wrap",
		columnGap: 6,
		marginTop: 8,
	},
	asText: { ...textStyles.footnote, color: colors.ink2 },
	asOther: { ...textStyles.footnote, fontWeight: "600", color: colors.accent },
	asCard: {
		marginTop: 16,
		borderRadius: radii.tile,
		backgroundColor: "#E2EDE7",
		padding: 14,
	},
	asTitle: { ...textStyles.headline, color: colors.ink },
	asRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
	asBtn: {
		flexGrow: 1,
		flexBasis: 0,
		minWidth: 130,
		minHeight: 44,
		alignItems: "center",
		justifyContent: "center",
		borderRadius: radii.btn,
		borderWidth: 1.5,
		borderColor: colors.accent,
		backgroundColor: colors.surface,
		paddingHorizontal: 10,
		paddingVertical: 8,
	},
	asYes: { backgroundColor: colors.accent },
	asYesTxt: {
		...textStyles.headline,
		fontSize: 15,
		color: colors.onCard,
		textAlign: "center",
	},
	asNoTxt: {
		...textStyles.headline,
		fontSize: 15,
		color: colors.accent,
		textAlign: "center",
	},
	title: { ...textStyles.title2, color: colors.ink },
	line: { ...textStyles.body, color: colors.ink2, marginTop: 8 },
	rows: { marginTop: 16, gap: 8 },
	row: {
		minHeight: 52,
		justifyContent: "center",
		borderRadius: radii.btn,
		borderWidth: 1.5,
		borderColor: colors.border,
		paddingHorizontal: 16,
		paddingVertical: 8,
	},
	rowTxt: { ...textStyles.headline, color: colors.ink },
	first: {
		alignItems: "center",
		backgroundColor: colors.accent,
		borderColor: colors.accent,
	},
	firstTxt: { color: colors.onCard },
	off: { opacity: 0.4 },
	input: {
		...textStyles.body,
		color: colors.ink,
		minHeight: 52,
		borderRadius: radii.btn,
		backgroundColor: colors.surface2,
		paddingHorizontal: 16,
	},
	looking: { minHeight: 48, justifyContent: "center", marginTop: 4 },
	lookingTxt: {
		...textStyles.headline,
		color: colors.accent,
		textAlign: "center",
	},
	failed: { ...textStyles.footnote, color: colors.neg, marginTop: 8 },
});
