/**
 * Send to several people (phase1636). Owner, 2026-12-31: 「发送的时候只有一个链接…
 * 都可以去做一些操作，同时他们之间也能看到互相的操作，它是一个累积的过程，所以不用在这层
 * 分开」. Those in the app get the list with one button, the others by one link
 * where each taps their own name, and everybody sees who picked what. A name
 * opens that person's letter.
 */
import {
	ActivityIndicator,
	Pressable,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { initials } from "../../../lib/agent/picks";
import { LINK, peopleWords } from "../../../lib/agent/several";
import { colors, explore, radii } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";
import { Question, ui } from "./flow-ui";
import { WatchNew } from "./steps";

/** What `busy` says while those in the app are sent theirs. */
export const TO_APP = "\napp";

export function StepSend({
	inApp,
	byLink,
	titleOf,
	greeting,
	sent,
	unsure,
	busy,
	onOpen,
	onSendInApp,
	onShare,
	onMarkSent,
	watchNew,
	onWatchNew,
}: {
	inApp: readonly string[];
	byLink: readonly string[];
	/** The title of a client's letter. */
	titleOf: (client: string) => string;
	greeting: (client: string) => string;
	sent: readonly string[];
	/** Whose share sheet closed without saying the link went. */
	unsure: Readonly<Record<string, boolean>>;
	/** What is on its way: a client, `LINK`, `TO_APP`. */
	busy: string | null;
	onOpen: (client: string) => void;
	onSendInApp: (clients: string[]) => void;
	/** One client's link, or `LINK` for the one for them all. */
	onShare: (client: string) => void;
	onMarkSent: (client: string) => void;
	watchNew: boolean;
	onWatchNew: (on: boolean) => void;
}) {
	const waiting = inApp.filter((c) => !sent.includes(c));
	const owed = byLink.filter((c) => !sent.includes(c));
	const oneLink = byLink.length > 1;
	const maybe = (oneLink ? [LINK] : owed).filter(
		(c) => unsure[c] && !sent.includes(c),
	);
	const person = (c: string, i: number, right: React.ReactNode) => (
		<View key={c} style={[s.row, i === 0 && ui.rowFirst]}>
			<Pressable
				style={({ pressed }) => [s.who, pressed && s.down]}
				onPress={() => onOpen(c)}
				accessibilityRole="button"
				accessibilityLabel={`${c}. Read or change the note`}
			>
				<View style={s.avatar}>
					<Text style={s.initials}>{initials(c)}</Text>
				</View>
				<View style={ui.rowText}>
					<Text style={ui.rowTitle} numberOfLines={1}>
						{c}
					</Text>
					<Text style={ui.rowSub} numberOfLines={1}>
						{titleOf(c)}
					</Text>
				</View>
			</Pressable>
			{right}
		</View>
	);
	const link = (c: string) => (
		<Pressable
			style={({ pressed }) => [s.share, (pressed || busy !== null) && s.down]}
			onPress={() => onShare(c)}
			disabled={busy !== null}
			hitSlop={6}
			accessibilityRole="button"
			accessibilityLabel={
				c === LINK ? "Share one link for all" : `Share ${c}’s link`
			}
		>
			{busy === c ? (
				<ActivityIndicator size="small" color={colors.accent} />
			) : (
				<Text style={s.shareTxt}>
					{sent.includes(c) ? "Share again" : "Share link"}
				</Text>
			)}
		</Pressable>
	);
	return (
		<>
			<Question
				title={`Send to ${inApp.length + byLink.length} people`}
				line="They share one list, and everyone sees who picked what. Tap a name to change your note."
			/>
			{inApp.length > 0 ? (
				<>
					<Text style={ui.label}>In the app</Text>
					{inApp.map((c, i) =>
						person(
							c,
							i,
							sent.includes(c) ? <Text style={s.sent}>Sent ✓</Text> : null,
						),
					)}
					{waiting.length > 0 ? (
						<Pressable
							style={[ui.cta, s.send, busy !== null && ui.ctaOff]}
							onPress={() => onSendInApp(waiting)}
							disabled={busy !== null}
							accessibilityRole="button"
						>
							{busy === TO_APP ? (
								<ActivityIndicator color={colors.onCard} />
							) : (
								<Text style={ui.ctaTxt} numberOfLines={1}>
									Send to {peopleWords(waiting.map(greeting))}
								</Text>
							)}
						</Pressable>
					) : null}
				</>
			) : null}
			{byLink.length > 0 ? (
				<>
					<Text style={ui.label}>By link</Text>
					{oneLink ? (
						<View style={s.one}>
							<View style={ui.rowText}>
								<Text style={ui.rowTitle}>One link for them all</Text>
								<Text style={ui.rowSub}>Each taps their own name.</Text>
							</View>
							{link(LINK)}
						</View>
					) : null}
					{byLink.map((c, i) => person(c, i, oneLink ? null : link(c)))}
				</>
			) : null}
			{/* iOS says of some real shares that the sheet was only closed
			    (phase1179): the agent may say it did go. */}
			{maybe.map((c) => (
				<Pressable
					key={c}
					style={s.mark}
					onPress={() => onMarkSent(c)}
					hitSlop={8}
					accessibilityRole="button"
				>
					<Text style={s.markTxt}>
						{c === LINK
							? "Sent the link already? Mark as sent"
							: `Sent ${greeting(c)}’s already? Mark as sent`}
					</Text>
				</Pressable>
			))}
			<View style={s.watch}>
				<WatchNew value={watchNew} onChange={onWatchNew} />
			</View>
		</>
	);
}

const s = StyleSheet.create({
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	who: {
		flex: 1,
		minWidth: 0,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 11,
	},
	down: { opacity: 0.6 },
	avatar: {
		width: 36,
		height: 36,
		borderRadius: 18,
		backgroundColor: colors.surface2,
		alignItems: "center",
		justifyContent: "center",
	},
	initials: { ...textStyles.footnote, fontWeight: "700", color: colors.accent },
	sent: { ...textStyles.footnote, fontWeight: "700", color: colors.accent },
	send: { marginTop: 8 },
	share: {
		minWidth: 92,
		height: 34,
		borderRadius: radii.pill,
		borderWidth: 1.5,
		borderColor: colors.accent,
		backgroundColor: colors.bg,
		paddingHorizontal: 13,
		alignItems: "center",
		justifyContent: "center",
	},
	shareTxt: {
		...textStyles.footnote,
		fontWeight: "700",
		color: colors.accent,
	},
	one: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		backgroundColor: explore.posBg,
		borderRadius: radii.tile,
		paddingLeft: 14,
		paddingRight: 12,
		paddingVertical: 12,
		marginBottom: 4,
	},
	mark: { alignSelf: "center", paddingTop: 12 },
	markTxt: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.accent,
	},
	watch: {
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
		marginTop: 14,
	},
});
