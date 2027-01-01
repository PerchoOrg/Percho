/**
 * A conversation between a buyer and an agent (phase1137), oldest first: the
 * messages with the community each was sent from, the Community Picks sent, and
 * on the agent's side what the buyer hearted and passed on.
 *
 * What a person wrote is drawn with React Native's own `Text`, as they wrote
 * it; a ready-made question reads in the reader's language.
 *
 * A message may send a community or a home (phase1172): its card, with the
 * words under it when there are any. Under the agent's newest message to a
 * client with no account the line is not "Sent": it says that it has not been
 * delivered, and offers to invite them.
 */
import type {
	MessageMedia,
	MessagePlace,
	ThreadItem,
} from "@percho/shared/messages";
import { type ReactNode, useMemo, useState } from "react";
import {
	FlatList,
	Image,
	Text as NativeText,
	Pressable,
	StyleSheet,
	View,
} from "react-native";
import { coverWideUrl } from "../../lib/api/base";
import {
	type ThreadRow,
	shortlistLines,
	threadRows,
	waitingState,
} from "../../lib/messages/thread";
import { openPlace } from "../../lib/place/open-card";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { AnswerMark, CoverMarks } from "../CoverMarks";
import { Text } from "../Text";
import { HomeCard } from "./HomeCard";
import { MediaGroup, MediaViewer } from "./MediaGroup";

export type PicksItem = Extract<ThreadItem, { kind: "picks" }>;

/** The other side has no account: what is written waits for them. */
export type Undelivered = {
	/** "Vivian" */
	name: string;
	onInvite: () => void;
};

/** When a client's account joined the agent, and the line that says so (phase1636). */
export type Joined = { at: string; line: ReactNode };

export function Conversation({
	items,
	pending = null,
	side,
	onPicks,
	undelivered,
	joined,
}: {
	items: readonly ThreadItem[];
	/** The message on its way. */
	pending?: ThreadItem | null;
	side: "buyer" | "agent";
	onPicks: (list: PicksItem) => void;
	undelivered?: Undelivered | undefined;
	joined?: Joined | undefined;
}) {
	const joinedAt = joined?.at ?? null;
	// Newest first: the list is drawn from its foot.
	const rows = useMemo(
		() =>
			threadRows(
				pending ? [...items, pending] : items,
				new Date(),
				joinedAt,
			).reverse(),
		[items, pending, joinedAt],
	);
	const last = items[items.length - 1];
	const sent = pending === null && last !== undefined && saidByMe(last);
	// A client with no account: the agent's newest message was passed on as a
	// link, or waits for them — whatever came after it.
	const waits = undelivered ? waitingState(items) : null;
	/** The photos and videos opened full screen, and which of them. */
	const [viewing, setViewing] = useState<{
		media: readonly MessageMedia[];
		index: number;
	} | null>(null);
	return (
		<>
			<FlatList
				style={styles.fill}
				contentContainerStyle={styles.content}
				data={rows}
				inverted
				keyExtractor={(r) => r.key}
				keyboardDismissMode="interactive"
				keyboardShouldPersistTaps="handled"
				showsVerticalScrollIndicator={false}
				ListHeaderComponent={
					waits && undelivered ? (
						<NotDelivered {...undelivered} byLink={waits === "link"} />
					) : sent ? (
						<Text style={styles.sent}>Sent</Text>
					) : null
				}
				renderItem={({ item: row }) =>
					row.kind === "joined" ? (
						<NativeText style={styles.joined}>{joined?.line}</NativeText>
					) : (
						<Row
							row={row}
							side={side}
							faded={
								pending !== null &&
								(row.kind === "item"
									? row.item.id === pending.id
									: row.kind !== "time" && row.of === pending.id)
							}
							onPicks={onPicks}
							onMedia={(media, index) => setViewing({ media, index })}
						/>
					)
				}
			/>
			<MediaViewer
				media={viewing?.media ?? []}
				index={viewing?.index ?? null}
				onClose={() => setViewing(null)}
			/>
		</>
	);
}

const saidByMe = (item: ThreadItem) => item.kind === "message" && item.mine;

/**
 * "Not delivered · Invite Vivian" — or, under what the agent passed on
 * themselves as a link, "Sent as a link · Invite Vivian" (phase1182): it
 * reached them, though not in the app. The agent's side only, so in English.
 * It said "Vivian needs the app" between the two until phase1176 (owner, on
 * his phone, where the line ran off the screen for "Yan & Vivian": 「去掉they
 * need app」).
 */
function NotDelivered({
	name,
	onInvite,
	byLink,
}: Undelivered & { byLink: boolean }) {
	return (
		<NativeText style={styles.sent}>
			{byLink ? "Sent as a link · " : "Not delivered · "}
			<NativeText
				style={styles.invite}
				onPress={onInvite}
				accessibilityRole="button"
			>
				{`Invite ${name}`}
			</NativeText>
		</NativeText>
	);
}

function Row({
	row,
	side,
	faded,
	onPicks,
	onMedia,
}: {
	row: Exclude<ThreadRow, { kind: "joined" }>;
	side: "buyer" | "agent";
	faded: boolean;
	onPicks: (list: PicksItem) => void;
	onMedia: (media: readonly MessageMedia[], index: number) => void;
}) {
	if (row.kind === "time") return <Text style={styles.time}>{row.line}</Text>;
	if (row.kind === "about") return <Place place={row.place} mine={row.mine} />;
	if (row.kind === "home")
		return (
			<HomeCard home={row.home} style={row.mine ? styles.right : styles.left} />
		);
	if (row.kind === "media")
		return (
			<MediaGroup
				media={row.media}
				faded={faded}
				onOpen={(index) => onMedia(row.media, index)}
				style={row.mine ? styles.right : styles.left}
			/>
		);
	const { item } = row;
	switch (item.kind) {
		case "message": {
			const shortlist = shortlistLines(item);
			return (
				<>
					{shortlist ? (
						<Shortlist lines={shortlist} mine={item.mine} />
					) : (
						<Bubble
							mine={item.mine}
							body={item.body}
							question={item.question !== null}
							faded={faded}
						/>
					)}
					{/* Written before they had the app, and theirs to open (phase1636).
					    The agent's side only, so in English. */}
					{item.waiting ? (
						<NativeText style={styles.waiting}>Not opened yet</NativeText>
					) : null}
				</>
			);
		}
		case "note":
			return (
				<View>
					<Text
						style={[styles.about, item.mine && styles.aboutMine]}
						numberOfLines={1}
					>
						{`About ${item.name}`}
					</Text>
					<Bubble mine={item.mine} body={item.body} />
				</View>
			);
		case "act":
			return (
				<View style={styles.act}>
					<AnswerMark answer={item.answer} />
					<NativeText style={styles.actTxt} numberOfLines={2}>
						{ACT[item.answer]}{" "}
						<NativeText style={styles.actName}>{item.name}</NativeText>
						{item.reason ? ` · ${item.reason}` : ""}
					</NativeText>
				</View>
			);
		case "picks":
			return <Picks list={item} side={side} onPress={() => onPicks(item)} />;
	}
}

/** The agent's side only, so in English. */
const ACT = { like: "Liked", maybe: "Maybe", pass: "Passed on" } as const;

export function Bubble({
	mine,
	body,
	question = false,
	faded = false,
}: {
	mine: boolean;
	body: string;
	/** A ready-made question: the app's own words. */
	question?: boolean;
	faded?: boolean;
}) {
	const style = [styles.bubbleTxt, mine && styles.bubbleTxtMine];
	return (
		<View
			style={[
				styles.bubble,
				mine ? styles.mine : styles.theirs,
				faded && styles.faded,
			]}
		>
			{question ? (
				<Text style={style}>{body}</Text>
			) : (
				<NativeText style={style} selectable>
					{body}
				</NativeText>
			)}
		</View>
	);
}

/** A client's shortlist: an answer a line, in the reader's language. */
function Shortlist({
	lines,
	mine,
}: {
	lines: NonNullable<ReturnType<typeof shortlistLines>>;
	mine: boolean;
}) {
	const style = [styles.bubbleTxt, mine && styles.bubbleTxtMine];
	return (
		<View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
			{lines.map(({ words, names }) =>
				names === null ? (
					<Text key={words} style={[style, styles.shortlist]}>
						{words}
					</Text>
				) : (
					<NativeText key={words} style={style} selectable>
						{words === "♥" ? "♥ " : <Text>{words}</Text>}
						{words === "♥" ? names : `: ${names}`}
					</NativeText>
				),
			)}
		</View>
	);
}

/** The community a message was sent from, over the message. */
function Place({ place, mine }: { place: MessagePlace; mine: boolean }) {
	return (
		<Pressable
			style={[styles.place, mine ? styles.right : styles.left]}
			onPress={() => void openPlace([], `/community/${place.slug}`, "messages")}
			accessibilityRole="button"
		>
			{place.cover ? (
				<Image
					resizeMethod="resize"
					source={{ uri: coverWideUrl(place.cover) }}
					style={styles.placeCover}
				/>
			) : (
				<View style={styles.placeCover} />
			)}
			<View style={styles.placeText}>
				<NativeText style={styles.placeName} numberOfLines={1}>
					{place.name}
				</NativeText>
				<NativeText style={styles.placeSub} numberOfLines={1}>
					{place.place}
				</NativeText>
			</View>
		</Pressable>
	);
}

function Picks({
	list,
	side,
	onPress,
}: {
	list: PicksItem;
	side: "buyer" | "agent";
	onPress: () => void;
}) {
	const mine = side === "agent";
	const state = list.draft
		? "Draft"
		: list.closed
			? "Closed"
			: list.openedAt
				? "Opened"
				: null;
	return (
		<Pressable
			style={[styles.list, mine ? styles.right : styles.left]}
			onPress={onPress}
			accessibilityRole="button"
		>
			<NativeText style={styles.listTitle} numberOfLines={2}>
				{list.title}
			</NativeText>
			<Text style={styles.listSub} numberOfLines={1}>
				{mine && state ? `${list.places} · ${state}` : list.places}
			</Text>
			{list.marks.length > 0 ? (
				<View style={styles.listCovers}>
					<CoverMarks marks={list.marks} />
				</View>
			) : null}
			{mine ? null : <Text style={styles.open}>Open</Text>}
		</Pressable>
	);
}

const styles = StyleSheet.create({
	fill: { flex: 1 },
	/** Drawn upside down: a short conversation starts at the top. */
	content: {
		flexGrow: 1,
		justifyContent: "flex-end",
		paddingHorizontal: 16,
		paddingVertical: 14,
		gap: 8,
	},
	left: { alignSelf: "flex-start" },
	right: { alignSelf: "flex-end" },
	time: {
		...textStyles.note,
		color: colors.ink3,
		textAlign: "center",
		marginTop: 8,
	},
	sent: { ...textStyles.note, color: colors.ink3, textAlign: "right" },
	invite: { fontWeight: "600", color: colors.accent },
	waiting: {
		...textStyles.note,
		color: colors.ink3,
		textAlign: "right",
		marginTop: 4,
	},
	joined: {
		...textStyles.footnote,
		color: colors.ink2,
		textAlign: "center",
		marginVertical: 8,
		marginHorizontal: 20,
	},
	shortlist: { fontWeight: "700" },
	bubble: {
		maxWidth: 272,
		borderRadius: 18,
		paddingVertical: 9,
		paddingHorizontal: 14,
	},
	mine: { alignSelf: "flex-end", backgroundColor: colors.accent },
	theirs: { alignSelf: "flex-start", backgroundColor: colors.surface2 },
	faded: { opacity: 0.6 },
	bubbleTxt: {
		...textStyles.body,
		fontSize: 16,
		lineHeight: 21,
		color: colors.ink,
	},
	bubbleTxtMine: { color: colors.onCard },
	about: { ...textStyles.note, color: colors.ink3, marginBottom: 4 },
	aboutMine: { textAlign: "right" },
	place: {
		width: 230,
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		padding: 7,
		borderRadius: 16,
		borderWidth: 1,
		borderColor: colors.border,
	},
	placeCover: {
		width: 44,
		height: 44,
		borderRadius: 10,
		backgroundColor: colors.surface2,
	},
	placeText: { flex: 1, minWidth: 0 },
	placeName: { ...textStyles.footnote, fontWeight: "600", color: colors.ink },
	placeSub: { ...textStyles.footnote, fontSize: 13, color: colors.ink2 },
	list: {
		width: 272,
		padding: 14,
		borderRadius: 16,
		borderWidth: 1,
		borderColor: colors.border,
	},
	listTitle: { ...textStyles.headline, fontSize: 16, color: colors.ink },
	listSub: { ...textStyles.footnote, color: colors.ink2, marginTop: 2 },
	listCovers: { marginTop: 10 },
	open: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.accent,
		textAlign: "center",
		overflow: "hidden",
		borderRadius: radii.pill,
		backgroundColor: colors.surface2,
		paddingVertical: 9,
		marginTop: 12,
	},
	act: { flexDirection: "row", alignItems: "center", gap: 8 },
	actTxt: { ...textStyles.footnote, color: colors.ink2, flex: 1 },
	actName: { fontWeight: "600", color: colors.ink },
});
