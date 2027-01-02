/**
 * New homes in a Community Picks list, before they go to the client
 * (phase888). Owner: 「agent subscribe 有更新再给clients发」 — the agent is told
 * first and chooses what goes. Opened, all of them are passed over and not
 * offered again, in this list or another of the same client's, sent or not
 * (phase1671; owner, 2027-01-01: 「点了review之后不管发不发都取消这个提示」). The
 * client's page has them all the same, among the homes for sale, and so has
 * ＋ › Homes for sale.
 *
 * Drawn again in phase1672 (owner, 2027-01-01, of the page with one new home on
 * it: 「这个页面再设计设计」, then 「做」 on `/demos/new-homes-v1`). The home is the
 * page: one alone across it with all its photographs, several as rows under
 * their community's name, and the photograph opens the home. Gone are the
 * community's own card with its figures, which the agent chose it by, and a
 * tick for a single home. Under the title stands what the client is looking
 * for. The message stays over the two buttons however many homes there are.
 *
 * To a client with the app the message goes into their conversation with each
 * home after it as a card of its own, and they are told once. Until then the
 * line went alone and said the home was "on your list below", with the list
 * above it. So five at most go at once, as from Homes for sale, and where more
 * are new none is ticked at first. To a client without the app it goes by the
 * share sheet, with the list's link, where the homes are marked NEW.
 */
import { HOMES_MAX } from "@percho/shared/messages";
import { greetingName } from "@percho/shared/picks";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
	ActivityIndicator,
	Alert,
	KeyboardAvoidingView,
	Pressable,
	ScrollView,
	Share,
	StyleSheet,
	Text,
	TextInput,
	View,
	useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FmlsDisclosure } from "../../../components/FmlsDisclosure";
import {
	HomeTick,
	LoneHome,
	NewHomesHead,
} from "../../../components/agent/picks/NewHomes";
import { PageBar, PageTitle } from "../../../components/page-bar/PageBar";
import {
	COLLAPSE_SCROLL_THROTTLE,
	usePageCollapse,
} from "../../../hooks/use-page-collapse";
import {
	type PickDetail,
	getPick,
	problem,
	sendPickHomes,
} from "../../../lib/agent/api";
import { lookAtHome } from "../../../lib/agent/look";
import {
	leftOutLine,
	newHomesMessage,
	newHomesTitle,
	sendText,
} from "../../../lib/agent/picks";
import { makeUuid } from "../../../lib/uuid";
import { useAgentStore } from "../../../state/agent";
import { colors, radii } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";

const SIDE = 20;

export default function SendHomesScreen() {
	const insets = useSafeAreaInsets();
	const { width } = useWindowDimensions();
	const { id } = useLocalSearchParams<{ id: string }>();
	const loadPicks = useAgentStore((s) => s.loadPicks);
	const [pick, setPick] = useState<PickDetail | null>(null);
	const [ticked, setTicked] = useState<readonly string[]>([]);
	/** The message follows the ticks until the agent writes their own. */
	const [own, setOwn] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const { collapsed, onScroll, onTitleLayout } = usePageCollapse();
	/** Each message keeps its id: sent again after a failure, it is the same one. */
	const messageIds = useRef(new Map<string, string>());
	const idOf = (what: string) => {
		const known = messageIds.current.get(what) ?? makeUuid();
		messageIds.current.set(what, known);
		return known;
	};

	useEffect(() => {
		if (!id) return;
		void getPick(id).then((r) => {
			if (!r.ok) {
				Alert.alert("Couldn’t open this list", "Please try again.");
				router.back();
				return;
			}
			const homes = r.data.pick.fresh.map((h) => h.id);
			setTicked(homes.length > HOMES_MAX ? [] : homes);
			setPick(r.data.pick);
			// Looked at. What is ticked is still sent from here; not saved, they
			// are offered again.
			if (homes.length > 0)
				void sendPickHomes(id, [], homes).then((saved) => {
					if (saved.ok) void loadPicks();
				});
		});
	}, [id, loadPicks]);

	if (!pick) {
		return (
			<View style={styles.screen}>
				<PageBar onBack={() => router.back()} />
				<View style={styles.center}>
					<ActivityIndicator color={colors.ink3} />
				</View>
			</View>
		);
	}

	const { fresh } = pick;
	const who = greetingName(pick.clientName);
	const hint = `Your message to ${who}`;
	const title = newHomesTitle(pick.clientName, fresh.length);
	const viaLink = !pick.threadId;
	const going = fresh.filter((h) => ticked.includes(h.id));
	const n = going.length;
	const sent = going.map((h) => h.id);
	const skipped = fresh.flatMap((h) => (ticked.includes(h.id) ? [] : h.id));
	const full = n >= HOMES_MAX;
	// Each community with new homes, in the list's order; a home whose
	// community is not on the list (should not happen) goes in a group of its own.
	const groups = [
		...pick.places.map((place) => ({
			place,
			homes: fresh.filter((h) => h.communityId === place.id),
		})),
		{
			place: null,
			homes: fresh.filter(
				(h) => !pick.places.some((p) => p.id === h.communityId),
			),
		},
	].filter((g) => g.homes.length > 0);
	const from = groups.filter((g) => g.homes.some((h) => ticked.includes(h.id)));
	const said =
		own ??
		newHomesMessage(
			pick.clientName,
			going,
			from.map((g) => g.place?.name ?? ""),
			viaLink,
		);
	// All the homes in one community: the link opens the list at it.
	const only = from.length === 1 ? from[0]?.place : null;
	const url = only ? `${pick.url}#${only.slug}` : pick.url;
	const lone = fresh.length === 1 ? fresh[0] : undefined;
	const loneIn = groups[0]?.place ?? null;
	const toggle = (homeId: string) =>
		setTicked((was) =>
			was.includes(homeId)
				? was.filter((h) => h !== homeId)
				: was.length >= HOMES_MAX
					? was
					: [...was, homeId],
		);

	/** Into their conversation: the line, then the homes, each a card. */
	const sendInApp = async () => {
		setBusy(true);
		const r = await sendPickHomes(pick.id, sent, skipped, {
			id: idOf("line"),
			body: said.trim(),
			homes: sent.map((listingId) => ({ id: idOf(listingId), listingId })),
		});
		setBusy(false);
		if (!r.ok) {
			Alert.alert("Couldn’t send it", problem(r));
			return;
		}
		void loadPicks();
		router.back();
	};

	const send = async () => {
		if (!viaLink) return sendInApp();
		const shared = await Share.share({
			message: sendText(said, url),
		}).catch(() => null);
		if (!shared || shared.action === Share.dismissedAction) return;
		setBusy(true);
		const r = await sendPickHomes(pick.id, sent, skipped);
		setBusy(false);
		if (!r.ok) {
			Alert.alert(
				"Sent, but not marked",
				`They may not show as NEW on ${who}’s page.`,
			);
		}
		void loadPicks();
		router.back();
	};

	/** None of them goes: they are not offered again. */
	const passOver = async () => {
		setBusy(true);
		const r = await sendPickHomes(
			pick.id,
			[],
			fresh.map((h) => h.id),
		);
		setBusy(false);
		if (!r.ok) {
			Alert.alert("Couldn’t save that", problem(r));
			return;
		}
		void loadPicks();
		router.back();
	};

	return (
		<KeyboardAvoidingView
			style={styles.screen}
			behavior="padding"
			// The home bar's room under the buttons is the keyboard's when it is up.
			keyboardVerticalOffset={-insets.bottom}
		>
			<PageBar
				onBack={() => router.back()}
				title={title}
				collapsed={collapsed}
			/>
			<ScrollView
				style={styles.fill}
				contentContainerStyle={styles.body}
				keyboardShouldPersistTaps="handled"
				onScroll={onScroll}
				scrollEventThrottle={COLLAPSE_SCROLL_THROTTLE}
			>
				<PageTitle flush onLayout={onTitleLayout}>
					{title}
				</PageTitle>
				{fresh.length === 0 ? (
					<Text style={styles.sub}>Nothing new since you last looked.</Text>
				) : pick.criteria?.length ? (
					<Text style={styles.sub}>
						{`${who}’s list: ${pick.criteria.join(" · ")}`}
					</Text>
				) : null}
				{lone ? (
					<LoneHome
						home={lone}
						width={width - SIDE * 2}
						community={loneIn?.name ?? null}
						verdict={loneIn?.reaction?.verdict ?? null}
						who={who}
					/>
				) : (
					groups.map(({ place, homes }) => (
						<View key={place?.id ?? "other"}>
							{place ? (
								<NewHomesHead
									name={place.name}
									verdict={place.reaction?.verdict ?? null}
									who={who}
								/>
							) : null}
							{homes.map((h) => {
								const on = ticked.includes(h.id);
								return (
									<HomeTick
										key={h.id}
										home={h}
										on={on}
										off={full && !on}
										onOpen={() =>
											lookAtHome(h.id, {
												on,
												...(full && !on ? { full: HOMES_MAX } : {}),
												toggle: () => toggle(h.id),
											})
										}
										onToggle={() => toggle(h.id)}
									/>
								);
							})}
						</View>
					))
				)}
				{fresh.length > 0 ? (
					<FmlsDisclosure variant="results" style={styles.fmls} />
				) : null}
			</ScrollView>
			{fresh.length > 0 ? (
				<View style={[styles.foot, { paddingBottom: insets.bottom + 12 }]}>
					<View style={styles.field}>
						{/* As tall as the text, by the same text unseen under it: a field
						    whose text is changed for it keeps the height of the one before. */}
						<View style={styles.fieldRoom}>
							<Text
								style={[styles.fieldText, styles.unseen]}
								accessibilityElementsHidden
								importantForAccessibility="no-hide-descendants"
							>
								{`${said || hint}\u200b`}
							</Text>
							<TextInput
								style={[StyleSheet.absoluteFill, styles.fieldText]}
								value={said}
								onChangeText={setOwn}
								placeholder={hint}
								placeholderTextColor={colors.ink3}
								accessibilityLabel={hint}
								multiline
								maxLength={1000}
							/>
						</View>
						{/* What goes under it, as the client will see it. */}
						{viaLink ? (
							<Text style={styles.link} numberOfLines={1}>
								{url.replace(/^https?:\/\/(www\.)?/, "")}
							</Text>
						) : null}
					</View>
					{n > 0 && skipped.length > 0 ? (
						<Text style={styles.leftOut}>{leftOutLine(skipped.length)}</Text>
					) : null}
					<View style={styles.buttons}>
						<Pressable
							style={({ pressed }) => [
								styles.button,
								styles.dont,
								(pressed || busy) && styles.off,
							]}
							onPress={() => void passOver()}
							disabled={busy}
							accessibilityRole="button"
						>
							<Text style={styles.dontTxt}>Don’t send</Text>
						</Pressable>
						<Pressable
							style={[
								styles.button,
								styles.cta,
								(n === 0 || busy) && styles.off,
							]}
							onPress={() => void send()}
							disabled={n === 0 || busy}
							accessibilityRole="button"
						>
							{busy ? (
								<ActivityIndicator color={colors.onCard} />
							) : (
								<Text style={styles.ctaTxt} numberOfLines={1}>
									{n === 0
										? `Choose up to ${HOMES_MAX}`
										: viaLink
											? "Share the link"
											: lone
												? `Send to ${who}`
												: `Send ${n} ${n === 1 ? "home" : "homes"}`}
								</Text>
							)}
						</Pressable>
					</View>
				</View>
			) : null}
		</KeyboardAvoidingView>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	fill: { flex: 1 },
	center: { flex: 1, alignItems: "center", justifyContent: "center" },
	body: { paddingHorizontal: SIDE, paddingBottom: 24 },
	sub: { ...textStyles.footnote, color: colors.ink2, marginTop: 2 },
	fmls: { paddingTop: 18 },
	foot: {
		paddingHorizontal: SIDE,
		paddingTop: 12,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
		backgroundColor: colors.bg,
	},
	field: {
		backgroundColor: colors.surface2,
		borderRadius: radii.btn,
		paddingHorizontal: 14,
		paddingVertical: 8,
	},
	fieldRoom: { maxHeight: 132, overflow: "hidden" },
	fieldText: {
		...textStyles.body,
		color: colors.ink,
		paddingVertical: 2,
		textAlignVertical: "top",
	},
	unseen: { opacity: 0 },
	link: { ...textStyles.footnote, color: colors.accent, marginTop: 4 },
	leftOut: {
		...textStyles.footnote,
		fontSize: 13,
		color: colors.ink2,
		textAlign: "center",
		marginTop: 8,
	},
	buttons: { flexDirection: "row", gap: 10, marginTop: 10 },
	button: {
		minHeight: 50,
		borderRadius: radii.btn,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 16,
	},
	dont: { backgroundColor: colors.surface2 },
	dontTxt: { ...textStyles.headline, color: colors.ink },
	cta: { flex: 1, backgroundColor: colors.cta },
	ctaTxt: { ...textStyles.headline, color: colors.onCard },
	off: { opacity: 0.5 },
});
