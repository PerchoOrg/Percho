/**
 * What the buyer's and the agent's conversation screens share (phase1137): the
 * page round a conversation, the message field at its foot, and what stands
 * there instead — signed out, blocked, or not to be read.
 */
import type { Blocked, ThreadItem } from "@percho/shared/messages";
import { router } from "expo-router";
import { type ReactNode, useState } from "react";
import {
	ActivityIndicator,
	KeyboardAvoidingView,
	Pressable,
	StyleSheet,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Conversing } from "../../hooks/use-conversation";
import { theyWrote } from "../../lib/messages/thread";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";
import { PageBar } from "../page-bar/PageBar";
import { Composer } from "./Composer";
import {
	PLUS_DISC,
	type PlusItem,
	PlusList,
	PlusListContext,
} from "./ComposerPlus";
import {
	Conversation,
	type Joined,
	type PicksItem,
	type Undelivered,
} from "./Conversation";
import { NoticesOff } from "./NoticesOff";

export function ThreadPage<P>({
	bar,
	items,
	conversation: c,
	side,
	onPicks,
	undelivered,
	joined,
	hearsOf,
	empty,
	children,
}: {
	/** Whose conversation it is: `ThreadBar`, or a plain bar until that is known. */
	bar: ReactNode;
	/** Null until it is read. */
	items: readonly ThreadItem[] | null;
	conversation: Conversing<P>;
	side: "buyer" | "agent";
	onPicks: (list: PicksItem) => void;
	/** Set when the other side has no account (phase1172). */
	undelivered?: Undelivered | undefined;
	/** The agent's side: when the client's account joined, and from where (phase1636). */
	joined?: Joined | undefined;
	/** Whose messages this phone would be told of: said when it is not. */
	hearsOf?: string | undefined;
	/** What stands where the conversation will be, before anything is in it. */
	empty?: string | undefined;
	/** The foot, once it is read. */
	children: ReactNode;
}) {
	const insets = useSafeAreaInsets();
	/** What the ＋ offers, while its list is up. */
	const [plus, setPlus] = useState<readonly PlusItem[] | null>(null);
	const footPad = insets.bottom + 8;
	return (
		<KeyboardAvoidingView
			style={styles.screen}
			behavior="padding"
			keyboardVerticalOffset={Math.min(0, 8 - insets.bottom)}
		>
			{/* What the keyboard pushes up, whole: the ＋'s list is placed in it,
			  so it stands on the ＋ with the keyboard up or down. */}
			<View style={styles.page}>
				{bar}
				{items ? (
					<PlusListContext.Provider value={setPlus}>
						{hearsOf ? (
							<NoticesOff
								line={`Notifications are off. You won't hear when ${hearsOf} writes.`}
								ask={theyWrote(items)}
							/>
						) : null}
						{empty && items.length === 0 && !c.pending && !joined ? (
							<View style={styles.fill}>
								<Text style={styles.stateTxt}>{empty}</Text>
							</View>
						) : (
							<Conversation
								items={items}
								pending={c.pending}
								side={side}
								onPicks={onPicks}
								undelivered={undelivered}
								joined={joined}
							/>
						)}
						<View style={[styles.foot, { paddingBottom: footPad }]}>
							{children}
						</View>
					</PlusListContext.Provider>
				) : c.failed ? (
					<State
						line={
							c.failed.gone ? "This conversation is not here." : c.failed.line
						}
						{...(c.failed.gone
							? {}
							: { button: "Try again", onPress: c.reload })}
					/>
				) : (
					<View style={styles.fill}>
						<ActivityIndicator color={colors.ink3} />
					</View>
				)}
				{plus ? (
					<PlusList
						items={plus}
						bottom={footPad + PLUS_DISC + 8}
						onClose={() => setPlus(null)}
					/>
				) : null}
			</View>
		</KeyboardAvoidingView>
	);
}

/** The message field, or why there is none. */
export function MessageFoot<P>({
	name,
	blocked,
	onUnblock,
	conversation: c,
	plus,
}: {
	/** "Vivian" */
	name: string;
	blocked: Blocked;
	onUnblock: () => void;
	conversation: Conversing<P>;
	/** What the ＋ beside the field offers (phase1172). */
	plus?: readonly PlusItem[];
}) {
	if (blocked === "me")
		return (
			<View style={styles.off}>
				<Text style={styles.offTxt}>{`You blocked ${name}.`}</Text>
				<Pressable onPress={onUnblock} hitSlop={12} accessibilityRole="button">
					<Text style={styles.offBtn}>Unblock</Text>
				</Pressable>
			</View>
		);
	if (blocked === "them")
		return (
			<Text style={styles.offTxt}>Messages are off in this conversation.</Text>
		);
	return (
		<Composer
			value={c.draft}
			onChange={c.setDraft}
			onSend={() => void c.send()}
			sending={c.pending !== null}
			placeholder={`Message ${name}`}
			{...(plus ? { plus } : {})}
		/>
	);
}

/** A conversation opened with nobody signed in; blank until that is known. */
export function SignedOutThread({
	known,
	onBack,
}: {
	known: boolean;
	onBack: () => void;
}) {
	return (
		<View style={styles.screen}>
			<PageBar onBack={onBack} title="Messages" collapsed />
			{known ? (
				<State
					line="Sign in to read your messages."
					button="Sign in"
					onPress={() => router.push("/auth")}
				/>
			) : null}
		</View>
	);
}

function State({
	line,
	button,
	onPress,
}: {
	line: string;
	button?: string;
	onPress?: () => void;
}) {
	return (
		<View style={styles.fill}>
			<Text style={styles.stateTxt}>{line}</Text>
			{button ? (
				<Pressable
					style={styles.stateBtn}
					onPress={onPress}
					accessibilityRole="button"
				>
					<Text style={styles.stateBtnTxt}>{button}</Text>
				</Pressable>
			) : null}
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	page: { flex: 1 },
	fill: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 32,
		gap: 16,
	},
	foot: { paddingHorizontal: 16, paddingTop: 8 },
	off: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		gap: 12,
	},
	offTxt: {
		...textStyles.footnote,
		color: colors.ink2,
		textAlign: "center",
		paddingVertical: 12,
	},
	offBtn: { ...textStyles.footnote, fontWeight: "600", color: colors.accent },
	stateTxt: { ...textStyles.body, color: colors.ink2, textAlign: "center" },
	stateBtn: {
		minHeight: 48,
		borderRadius: radii.btn,
		backgroundColor: colors.cta,
		paddingHorizontal: 24,
		justifyContent: "center",
	},
	stateBtnTxt: { ...textStyles.headline, color: colors.onCard },
});
