import type { Lang } from "@percho/shared/lang";
import { txLetter } from "@percho/shared/lang-tx";
import {
	PASS_REASONS,
	PASS_REASON_WORDS,
	type PassReason,
	answerSender,
} from "@percho/shared/picks";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
	ActivityIndicator,
	Image,
	Keyboard,
	KeyboardAvoidingView,
	Text as NativeText,
	Platform,
	Pressable,
	ScrollView,
	StyleSheet,
	View,
	useWindowDimensions,
} from "react-native";
/**
 * An agent's Community Picks, read and answered in the app by the buyer they
 * were sent to (phase919; owner: 「作为buyer from your agent picks 要in app
 * 查看 不要跳转到网页最好」). Opened from the agent's row on the Messages tab
 * (the You tab's FROM YOUR AGENT until phase1148).
 *
 * What the web page `/p/<code>` shows, drawn natively: the agent's card, the
 * letter, then each place — its tour playing in place, the agent's line, its
 * three figures, the homes in budget (a community's), and a heart / a pass / a
 * note that reach the agent as the page's do. "Explore this neighborhood"
 * (or city) opens the place's card in the app (phase1471), and from it the
 * place's own page, with its highlights, map and tools. The list is marked
 * opened when the screen loads.
 *
 * Signed in, a like here is also the app's own (phase921; owner: 「如果用户
 * 已经注册了 在picks里的喜欢与否应该直接反映在app里」): it likes and saves the
 * place, as a card's heart does; and the answers given on the web page before
 * are taken in when the list opens. A pass is an answer to the agent alone
 * (`state/pick-verdict.ts`).
 *
 * An answer that does not reach the server is tried again, and when it still
 * does not, the card goes back to what the server has and says so (phase1586).
 *
 * A card runs as the web page's does since phase926 (phase947): name, the
 * agent's line, the figures as tiles, what research found about the community
 * (phase1214), "N homes for sale in your budget"
 * (with how many are new, phase951) as a full-width button, the answers, then "Explore this neighborhood" at
 * the foot — the app's own page standing for the web's Highlights / Map / Tools.
 *
 * A page made for one buyer (phase1063.8; owner: 「app买家侧也做」) reads here as
 * it does on the web: what they asked for under the letter, one map of the
 * picks with each card's number, why each community is there, the homes that
 * fit with their year, a Maybe beside the heart and the pass, a reason under a
 * pass, and "Your shortlist" at the foot with the button that tells the agent.
 * How far a tour was watched, the map and a community's homes opened are told
 * to the page's own routes, as the web tells them.
 *
 * It is also the agent's preview (phase1122; owner: 「Preview能只做站内预览吗
 * 所有分享出去的都是正式可以吗」, 「做」 off `/demos/picks-preview-v1`): opened
 * with `preview=1` from the list's page or Send picks, or by the agent who made
 * the list from any link to it. A band says so, nothing tapped is sent or kept,
 * and Share link at the foot sends the client's own link. A preview has no link
 * of its own, so none can be passed on.
 *
 * Under the agent's name are Message, Call and Email (phase1137): a message is
 * written in the app, and stays in one conversation with the lists sent there.
 *
 * It is in the language the agent chose for this client (phase1135), as the
 * web page is, its tours' subtitles too; the band and Share link, which are the
 * agent's, stay English. What the agent or the client wrote is as they wrote it.
 */
import MapView, { Marker } from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FmlsListingTag } from "../../components/FmlsListingTag";
import { InLanguage, Text, TextInput } from "../../components/Text";
import { SpotlightPlayer } from "../../components/agent/SpotlightPlayer";
import { NewBadge } from "../../components/agent/picks/NewBadge";
import { ui } from "../../components/agent/picks/flow-ui";
import { FactsInCard } from "../../components/community/Facts";
import { androidMap } from "../../components/map/android";
import { PageBar, PageTitle } from "../../components/page-bar/PageBar";
import { FactsBlock } from "../../components/you/FactsBlock";
import {
	COLLAPSE_SCROLL_THROTTLE,
	usePageCollapse,
} from "../../hooks/use-page-collapse";
import { updatePick } from "../../lib/agent/api";
import { callAgent, contactAgent, emailAgent } from "../../lib/agent/contact";
import {
	dollars,
	figureParts,
	homeSpecs,
	homesButtonLabel,
	initials,
	sendText,
} from "../../lib/agent/picks";
import { sentTo } from "../../lib/agent/sent-to";
import { shareOut } from "../../lib/agent/share-out";
import { openPlace } from "../../lib/place/open-card";
import { askForPush } from "../../lib/push/device";
import { SHARE_HOST } from "../../lib/share/share-link";
import { trackUsage } from "../../lib/usage/track";
import {
	type BuyerPickPage,
	type BuyerPickPlace,
	type BuyerVerdict,
	type OwnPick,
	answerPick,
	claimPick,
	getPickPage,
} from "../../lib/you/agent-picks";
import { NOTE_SETTLE_MS, noteUnderKeyboard } from "../../lib/you/note-box";
import { useAgentStore } from "../../state/agent";
import { useAuthStore } from "../../state/auth";
import { useLastPick } from "../../state/last-pick";
import { takeAnswer } from "../../state/pick-verdict";
import { colors, explore, radii, redline } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

type Open = Extract<BuyerPickPage, { closed: false }>;
type Agent = Open["agent"];
/** What the page does with an answer: told to its routes, or nothing in a preview. */
type Tell = (
	path: Parameters<typeof answerPick>[1],
	body: Parameters<typeof answerPick>[2],
) => Promise<boolean>;

const passReasonOf = (value: string | null | undefined): PassReason | null =>
	PASS_REASONS.find((r) => r === value) ?? null;

export default function BuyerPicksScreen() {
	const {
		code,
		preview: asked,
		client,
	} = useLocalSearchParams<{
		code: string;
		preview?: string;
		/** The client of Send picks this is the preview for: sharing it moves the flow on. */
		client?: string;
	}>();
	const insets = useSafeAreaInsets();
	const { width } = useWindowDimensions();
	const [page, setPage] = useState<BuyerPickPage | null>(null);
	const [mine, setMine] = useState<OwnPick | null>(null);
	const preview = asked === "1" || mine !== null;
	const [failed, setFailed] = useState(false);
	const { collapsed, onScroll, onTitleLayout } = usePageCollapse();
	const signedIn = useAuthStore((s) => s.session !== null);

	// Opened signed in — from the link (phase931) or after signing in here — the
	// list is the buyer's, under FROM YOUR AGENT. The server leaves out the
	// agent who made it.
	useEffect(() => {
		if (code && signedIn && asked !== "1") void claimPick(code);
	}, [code, signedIn, asked]);

	useEffect(() => {
		if (!code) return;
		void getPickPage(code).then((r) => {
			if (!r.ok) {
				setFailed(true);
				return;
			}
			setPage(r.data.page);
			setMine(r.data.mine ?? null);
			if (r.data.page.closed || asked === "1" || r.data.mine) return;
			useLastPick.getState().opened(code);
			void answerPick(code, "seen", {});
			// What they answered on the web page, taken into the app.
			const userId = useAuthStore.getState().session?.user.id;
			if (userId) {
				for (const p of r.data.page.places) {
					void takeAnswer(userId, r.data.page.code, p, p.reaction.verdict);
				}
				// A new home in budget here comes to the phone first (phase945).
				void askForPush();
			}
		});
	}, [code, asked]);

	const open = page && !page.closed ? page : null;
	const fit = open?.homesAre === "brief";
	// Each card keeps its own answer; the screen keeps the count for the send box.
	const [verdicts, setVerdicts] = useState<Record<string, BuyerVerdict | null>>(
		{},
	);
	const [unsent, setUnsent] = useState(true);
	const [mapOpen, setMapOpen] = useState(false);
	const scroller = useRef<ScrollView | null>(null);
	const cardTops = useRef<Record<string, number>>({});
	// Android: how far the page is scrolled, for a note's box to be moved by
	// what is left of it under the keyboard (`PlaceCard`).
	const scrolledTo = useRef(0);
	const scrollOn = useCallback((by: number) => {
		scroller.current?.scrollTo({ y: scrolledTo.current + by, animated: true });
	}, []);
	useEffect(() => {
		if (!open) return;
		setVerdicts(
			Object.fromEntries(open.places.map((p) => [p.id, p.reaction.verdict])),
		);
		setUnsent(!open.answersSent);
	}, [open]);
	const points = useMemo(
		() =>
			(open?.places ?? []).flatMap((p, i) =>
				p.at ? [{ id: p.id, name: p.name, n: i + 1, ...p.at }] : [],
			),
		[open],
	);
	const hasMap = fit && points.length > 1;
	const tell: Tell = (path, body) =>
		preview ? Promise.resolve(true) : answerPick(code, path, body);
	/** From the preview: the client's own link; sharing a draft makes it Active (phase921). */
	const share = async () => {
		if (!open) return;
		// Sent only when it was (phase1179): a sheet closed leaves a draft a draft.
		if (!(await shareOut(sendText(open.title, `${SHARE_HOST}/p/${open.code}`))))
			return;
		if (mine?.draft) {
			const r = await updatePick(mine.id, { shared: true });
			if (r.ok) setMine({ ...mine, draft: false });
			void useAgentStore.getState().loadPicks();
		}
		if (!client) return;
		const userId = useAuthStore.getState().session?.user.id ?? null;
		if (!sentTo(userId, client)) router.back();
	};
	return (
		<View style={styles.screen}>
			<PageBar
				{...(preview
					? { onClose: () => router.back() }
					: { onBack: () => router.back() })}
				title={preview ? "Preview" : (open?.agent.name ?? "")}
				collapsed={preview || collapsed}
			/>
			{preview && open ? (
				<View style={styles.band}>
					<Text style={styles.bandTxt}>
						What {open.clientName} sees. Nothing you tap here is saved.
					</Text>
				</View>
			) : null}
			{!page ? (
				<View style={styles.center}>
					{failed ? (
						<Text style={styles.sub}>Couldn’t open these picks.</Text>
					) : (
						<ActivityIndicator color={colors.ink3} />
					)}
				</View>
			) : page.closed ? (
				<View style={styles.center}>
					<InLanguage lang={page.lang ?? "en"}>
						<Text style={styles.sub}>
							This list was closed by {page.agentName}.
						</Text>
					</InLanguage>
				</View>
			) : (
				<InLanguage lang={page.lang ?? "en"}>
					{/* Android: the page ends at the keyboard, so the note being written is above it. */}
					<KeyboardAvoidingView
						style={styles.fill}
						behavior="padding"
						enabled={Platform.OS === "android"}
					>
						<ScrollView
							ref={scroller}
							contentContainerStyle={[
								styles.body,
								preview && styles.bodyUnderBand,
							]}
							onScroll={
								Platform.OS === "android"
									? (e) => {
											scrolledTo.current = e.nativeEvent.contentOffset.y;
											onScroll(e);
										}
									: onScroll
							}
							scrollEventThrottle={COLLAPSE_SCROLL_THROTTLE}
						>
							<AgentRow agent={page.agent} preview={preview} />
							<PageTitle flush onLayout={onTitleLayout}>
								{page.title}
							</PageTitle>
							{page.note ? (
								<NativeText style={styles.note}>
									{txLetter(page.note, page.lang ?? "en")}
								</NativeText>
							) : null}
							{page.criteria.length > 0 ? (
								<Text style={styles.criteria}>{page.criteria.join(" · ")}</Text>
							) : null}
							{hasMap ? (
								<>
									<Pressable
										style={styles.homesBtn}
										onPress={() => {
											if (!mapOpen) void tell("event", { kind: "map" });
											setMapOpen((o) => !o);
										}}
										accessibilityRole="button"
										accessibilityState={{ expanded: mapOpen }}
									>
										<Text style={styles.homesTxt}>
											See all {points.length} on a map {mapOpen ? "▾" : "›"}
										</Text>
									</Pressable>
									{mapOpen ? (
										<PicksMap
											points={points}
											onPick={(id) => {
												const y = cardTops.current[id];
												if (y !== undefined)
													scroller.current?.scrollTo({ y, animated: true });
											}}
										/>
									) : null}
								</>
							) : null}
							{(page.blocks ?? []).map((b) => (
								<FactsBlock key={b.title.en} block={b} width={width - 40} />
							))}
							{page.places.map((p, i) => (
								<View
									key={p.id}
									onLayout={(e) => {
										cardTops.current[p.id] = e.nativeEvent.layout.y;
									}}
								>
									<PlaceCard
										code={page.code}
										tell={tell}
										lang={page.lang ?? "en"}
										preview={preview}
										place={p}
										number={hasMap && p.at ? i + 1 : null}
										agent={page.agent}
										fit={fit}
										homesFit={page.homesFit ?? fit}
										onVerdict={(v) =>
											setVerdicts((all) => ({ ...all, [p.id]: v }))
										}
										onAnswer={() => setUnsent(true)}
										scrollOn={scrollOn}
									/>
								</View>
							))}
							{fit ? (
								<SendAnswers
									agentFirst={page.agent.name.split(" ")[0] ?? page.agent.name}
									verdicts={page.places.map((p) => verdicts[p.id] ?? null)}
									unsent={unsent}
									sentBefore={page.answersSent === true}
									onSend={async () => {
										const ok = await tell("answer", {});
										if (ok) setUnsent(false);
										return ok;
									}}
								/>
							) : null}
						</ScrollView>
					</KeyboardAvoidingView>
				</InLanguage>
			)}
			{preview && open ? (
				<View style={[ui.foot, { paddingBottom: insets.bottom + 12 }]}>
					<Pressable
						style={ui.cta}
						onPress={() => void share()}
						accessibilityRole="button"
					>
						<Text style={ui.ctaTxt}>Share link</Text>
					</Pressable>
				</View>
			) : null}
		</View>
	);
}

function Face({ agent, size }: { agent: Agent; size: number }) {
	const round = { width: size, height: size, borderRadius: size / 2 };
	return agent.photoUrl ? (
		<Image
			resizeMethod="resize"
			source={{ uri: agent.photoUrl }}
			style={[styles.face, round]}
		/>
	) : (
		<View style={[styles.face, styles.faceEmpty, round]}>
			<Text style={[styles.faceTxt, { fontSize: Math.round(size * 0.36) }]}>
				{initials(agent.name)}
			</Text>
		</View>
	);
}

/**
 * Who sent it, over the ways to reach them (phase1137; owner: 「message > call >
 * email, but we need all of them somewhere available for buyers to contact」).
 */
function AgentRow({ agent, preview }: { agent: Agent; preview: boolean }) {
	const { id, phone, email } = agent;
	const canWrite = id !== undefined && email !== null && agent.messages;
	return (
		<>
			<View style={styles.agent}>
				<Face agent={agent} size={44} />
				<View style={styles.agentText}>
					<Text style={styles.agentName} numberOfLines={1}>
						{agent.name}
					</Text>
					{agent.brokerage ? (
						<Text style={styles.sub} numberOfLines={1}>
							{agent.brokerage}
						</Text>
					) : null}
				</View>
			</View>
			<View style={styles.reach}>
				{canWrite ? (
					<Pressable
						style={[styles.pill, styles.pillFirst]}
						// The agent looking over their own list writes to nobody.
						disabled={preview}
						onPress={() => contactAgent({ ...agent, agentId: id, email }, null)}
						accessibilityRole="button"
					>
						<Text style={[styles.pillTxt, styles.pillFirstTxt]}>Message</Text>
					</Pressable>
				) : null}
				{phone ? (
					<Pressable
						style={styles.pill}
						onPress={() => callAgent(phone)}
						accessibilityRole="button"
					>
						<Text style={styles.pillTxt}>Call</Text>
					</Pressable>
				) : null}
				{email ? (
					<Pressable
						style={styles.pill}
						onPress={() => emailAgent(email)}
						accessibilityRole="button"
					>
						<Text style={styles.pillTxt}>Email</Text>
					</Pressable>
				) : null}
			</View>
		</>
	);
}

/** Every community of a buyer's page on one map, each a numbered pin that brings its card up. */
function PicksMap({
	points,
	onPick,
}: {
	points: readonly {
		id: string;
		name: string;
		n: number;
		lat: number;
		lng: number;
	}[];
	onPick: (id: string) => void;
}) {
	const lats = points.map((p) => p.lat);
	const lngs = points.map((p) => p.lng);
	const span = (v: number[]) => Math.max(...v) - Math.min(...v);
	const mid = (v: number[]) => (Math.max(...v) + Math.min(...v)) / 2;
	return (
		<MapView
			style={styles.map}
			{...androidMap}
			initialRegion={{
				latitude: mid(lats),
				longitude: mid(lngs),
				// Room around the outermost pins.
				latitudeDelta: Math.max(span(lats) * 1.5, 0.02),
				longitudeDelta: Math.max(span(lngs) * 1.5, 0.02),
			}}
			rotateEnabled={false}
			pitchEnabled={false}
		>
			{points.map((p) => (
				<Marker
					key={p.id}
					coordinate={{ latitude: p.lat, longitude: p.lng }}
					title={p.name}
					onPress={() => onPick(p.id)}
				>
					<View style={styles.pin}>
						<Text style={styles.pinTxt}>{p.n}</Text>
					</View>
				</Marker>
			))}
		</MapView>
	);
}

function PlaceCard({
	code,
	tell,
	lang,
	preview,
	place,
	number,
	agent,
	fit,
	homesFit,
	onVerdict,
	onAnswer,
	scrollOn,
}: {
	code: string;
	tell: Tell;
	lang: Lang;
	/** The agent's look: an answer stays off the app's own hearts too. */
	preview: boolean;
	place: BuyerPickPlace;
	/** Its number on the map of the picks; null when the page has no map. */
	number: number | null;
	agent: Agent;
	/** A page made for one buyer: a Maybe, reasons, the homes that fit. */
	fit: boolean;
	/** The homes answer more than a price: "that fit", not "in your budget". */
	homesFit: boolean;
	onVerdict: (v: BuyerVerdict | null) => void;
	/** An answer of any kind was given: what was sent to the agent is no longer all of it. */
	onAnswer: () => void;
	/** Scrolls the page on by this much (Android, a note being written). */
	scrollOn: (by: number) => void;
}) {
	const { width } = useWindowDimensions();
	const [verdict, setVerdict] = useState(place.reaction.verdict);
	const [passReason, setPassReason] = useState(
		passReasonOf(place.reaction.passReason),
	);
	const [note, setNote] = useState(place.reaction.note ?? "");
	const [saved, setSaved] = useState(place.reaction.note ?? "");
	const [writing, setWriting] = useState(false);
	const [homesOpen, setHomesOpen] = useState(false);
	const city = place.kind === "city";
	const homes = place.homesInBudget;
	const outside = place.homesAll - homes.length;
	const freshCount = homes.filter((h) => h.isNew).length;
	// The films are cut tall; the card shows them tall, not past most of a screen.
	const filmHeight = Math.min(Math.round((width - 40) * 1.46), 520);

	// What the server has, for an answer that does not get there.
	const kept = useRef({ verdict, passReason, note: saved });
	const [sendAnswer] = useState(() => answerSender());
	const [sendNote] = useState(() => answerSender());
	const [notSent, setNotSent] = useState(false);

	const show = (v: BuyerVerdict | null, why: PassReason | null) => {
		setVerdict(v);
		setPassReason(why);
		onVerdict(v);
	};
	const answer = async (
		v: BuyerVerdict | null,
		why: PassReason | null,
		reason = false,
	) => {
		show(v, why);
		setNotSent(false);
		onAnswer();
		const went = await sendAnswer(() =>
			tell("react", {
				communityId: place.id,
				// A reason goes alone once its pass is there.
				...(reason ? { passReason: why } : {}),
				...(reason && kept.current.verdict === "pass" ? {} : { verdict: v }),
			}),
		);
		if (went === "failed") {
			show(kept.current.verdict, kept.current.passReason);
			setNotSent(true);
		}
		if (went !== "sent") return;
		kept.current = { ...kept.current, verdict: v, passReason: why };
		const userId = useAuthStore.getState().session?.user.id;
		if (!preview && userId) void takeAnswer(userId, code, place, v);
	};
	const choose = (v: BuyerVerdict) =>
		void answer(verdict === v ? null : v, null);
	const chooseReason = (r: PassReason) =>
		void answer("pass", passReason === r ? null : r, true);
	// Android brings the line being written above the keyboard and no more:
	// the box's own Save button, under it, stayed out of sight. So the whole
	// box is brought up — when the keyboard is up, and again as the note
	// grows a line. (iOS's keyboard does not cover the page this way.)
	const noteBox = useRef<View>(null);
	const keyboardTop = useRef<number | null>(null);
	const showNoteBox = useCallback(() => {
		const top = keyboardTop.current;
		if (top === null) return;
		noteBox.current?.measureInWindow((_x, y, _w, h) => {
			const under = noteUnderKeyboard(y, h, top);
			if (under > 0) scrollOn(under);
		});
	}, [scrollOn]);
	useEffect(() => {
		if (Platform.OS !== "android" || !writing) return;
		let timer: ReturnType<typeof setTimeout> | undefined;
		const up = (screenY: number) => {
			keyboardTop.current = screenY;
			// Once the page has drawn itself above the keyboard.
			clearTimeout(timer);
			timer = setTimeout(showNoteBox, NOTE_SETTLE_MS);
		};
		const shown = Keyboard.addListener("keyboardDidShow", (e) =>
			up(e.endCoordinates.screenY),
		);
		// Already up: a second note opened while the first was being written.
		const now = Keyboard.metrics();
		if (now) up(now.screenY);
		return () => {
			clearTimeout(timer);
			shown.remove();
			keyboardTop.current = null;
		};
	}, [writing, showNoteBox]);

	const saveNote = async () => {
		const text = note.trim();
		setSaved(text);
		setWriting(false);
		setNotSent(false);
		onAnswer();
		const went = await sendNote(() =>
			tell("react", { communityId: place.id, note: text || null }),
		);
		if (went === "sent") kept.current = { ...kept.current, note: text };
		if (went !== "failed") return;
		// The words stay in the box, to be sent again.
		setSaved(kept.current.note);
		setWriting(true);
		setNotSent(true);
	};

	return (
		<View style={styles.card}>
			{place.film ? (
				<SpotlightPlayer
					url={place.film.url}
					poster={place.film.poster || place.cover}
					height={filmHeight}
					filmWidth={width - 40}
					{...(place.subtitles
						? { subtitles: place.subtitles, spoken: lang === "en" }
						: {})}
					onStart={() =>
						void tell("seen", { communityId: place.id, watched: true })
					}
					{...(fit
						? {
								onReach: (pct: 25 | 50 | 90) =>
									void tell("event", {
										kind: "watch",
										placeId: place.id,
										pct,
									}),
							}
						: {})}
				/>
			) : (
				<Image
					resizeMethod="resize"
					source={{ uri: place.cover }}
					style={[styles.cover, { height: Math.round((width - 40) * 0.75) }]}
				/>
			)}
			{/* New homes here since the agent last sent (phase951; owner: 「右上角
			    标记一个new」); the button below says how many. */}
			{freshCount > 0 ? <NewBadge /> : null}
			<View style={styles.cardBody}>
				<View style={styles.nameRow}>
					{number !== null ? (
						<View style={styles.number}>
							<Text style={styles.pinTxt}>{number}</Text>
						</View>
					) : null}
					<Text style={[styles.name, styles.nameText]}>{place.name}</Text>
				</View>
				<Text style={styles.sub}>{place.place}</Text>
				{place.basis && place.basis.length > 0 ? (
					<Text style={styles.basis}>{place.basis.join(" · ")}</Text>
				) : null}
				{place.reason ? (
					<View style={styles.reason}>
						<Face agent={agent} size={22} />
						<NativeText style={styles.reasonTxt}>“{place.reason}”</NativeText>
					</View>
				) : null}
				<View style={styles.figures}>
					{/* The feed card's four, two to a row (phase1121). */}
					{place.price ? (
						<Figure value={place.price} label="median price" />
					) : null}
					{place.facts.slice(0, 3).map((f) => (
						<Figure key={f} {...figureParts(f)} />
					))}
				</View>
				{place.placeFacts ? (
					<FactsInCard
						facts={place.placeFacts}
						onOpen={() => {
							if (!preview)
								trackUsage({
									type: "facts_open",
									from: "picks",
									place: place.slug,
								});
						}}
					/>
				) : null}

				{city ? null : homes.length > 0 ? (
					<Pressable
						style={styles.homesBtn}
						onPress={() => {
							if (fit && !homesOpen)
								void tell("event", { kind: "homes", placeId: place.id });
							setHomesOpen((o) => !o);
						}}
						accessibilityRole="button"
						accessibilityState={{ expanded: homesOpen }}
					>
						<Text
							style={styles.homesTxt}
							numberOfLines={1}
							adjustsFontSizeToFit
							minimumFontScale={0.8}
						>
							{homesButtonLabel(homes.length, freshCount, homesFit)}{" "}
							{homesOpen ? "▾" : "›"}
						</Text>
					</Pressable>
				) : (
					<Text style={styles.homesNone}>
						{homesFit
							? "No homes for sale that fit right now"
							: "No homes for sale in your budget right now"}
					</Text>
				)}
				{homesOpen
					? homes.map((h) => (
							<Pressable
								key={h.id}
								style={styles.home}
								onPress={() => {
									void tell("seen", { communityId: place.id, homeId: h.id });
									router.push({
										pathname: "/listing/[id]",
										params: { id: h.id },
									});
								}}
								accessibilityRole="button"
							>
								{h.photo ? (
									<Image
										resizeMethod="resize"
										source={{ uri: h.photo }}
										style={styles.homePhoto}
									/>
								) : (
									<View style={styles.homePhoto} />
								)}
								<View style={styles.homeText}>
									<Text style={styles.homePrice}>
										{dollars(h.price)}
										{h.isNew ? <Text style={styles.newTag}> NEW</Text> : null}
										{h.fresh ? (
											<Text style={styles.freshTag}>
												{h.fresh === "new" ? "  New build" : "  Updated"}
											</Text>
										) : null}
									</Text>
									{h.tags?.length ? (
										<Text style={styles.freshTag} numberOfLines={1}>
											{h.tags.join(" · ")}
										</Text>
									) : null}
									<Text style={styles.sub} numberOfLines={1}>
										{homeSpecs(h, fit ? h.built : null)}
									</Text>
									{h.address ? (
										<NativeText style={styles.sub} numberOfLines={1}>
											{h.address}
										</NativeText>
									) : null}
									{h.office ? (
										<NativeText style={styles.office} numberOfLines={1}>
											{h.office}
										</NativeText>
									) : null}
									<FmlsListingTag
										mlsNumber={h.mls}
										updatedAt={h.updatedAt}
										tone="light"
									/>
								</View>
							</Pressable>
						))
					: null}
				{homesOpen && outside > 0 ? (
					<Text style={styles.homesNone}>
						{outside} more for sale here{" "}
						{homesFit ? "outside your search" : "outside your budget"}
					</Text>
				) : null}

				<View style={styles.choices}>
					<Choice
						label="Like"
						glyph={verdict === "like" ? "♥" : "♡"}
						tone="like"
						on={verdict === "like"}
						onPress={() => choose("like")}
					/>
					{fit ? (
						<Choice
							label="Maybe"
							glyph="?"
							tone="maybe"
							on={verdict === "maybe"}
							onPress={() => choose("maybe")}
						/>
					) : null}
					<Choice
						label="Not for us"
						glyph="✕"
						tone="pass"
						on={verdict === "pass"}
						onPress={() => choose("pass")}
					/>
					<Choice
						label={saved ? "Edit note" : "Note"}
						glyph="✎"
						tone="note"
						on={writing || Boolean(saved)}
						onPress={() => setWriting((w) => !w)}
					/>
				</View>
				{fit && verdict === "pass" ? (
					<View style={styles.reasons}>
						{PASS_REASONS.map((r) => (
							<Pressable
								key={r}
								style={[styles.reasonChip, passReason === r && styles.reasonOn]}
								onPress={() => chooseReason(r)}
								accessibilityRole="button"
								accessibilityState={{ selected: passReason === r }}
							>
								<Text
									style={[
										styles.reasonChipTxt,
										passReason === r && styles.reasonOnTxt,
									]}
								>
									{PASS_REASON_WORDS[r]}
								</Text>
							</Pressable>
						))}
					</View>
				) : null}
				{writing ? (
					<View
						ref={noteBox}
						style={styles.noteBox}
						{...(Platform.OS === "android" ? { onLayout: showNoteBox } : {})}
					>
						<TextInput
							style={styles.noteInput}
							value={note}
							onChangeText={setNote}
							placeholder={`A note for ${agent.name.split(" ")[0] ?? agent.name}`}
							placeholderTextColor={colors.ink3}
							multiline
							maxLength={1000}
							autoFocus
						/>
						<Pressable
							style={styles.noteSave}
							onPress={() => void saveNote()}
							accessibilityRole="button"
						>
							<Text style={styles.noteSaveTxt}>Save note</Text>
						</Pressable>
					</View>
				) : saved ? (
					<NativeText style={styles.savedNote}>“{saved}”</NativeText>
				) : null}
				{notSent ? (
					<Text style={styles.failed}>
						That didn’t go through. Please try again.
					</Text>
				) : null}

				{/* Its card in the app, and behind that its own page: the film's
				    places, the map, the tools — the web card's Highlights / Map /
				    Tools, at the foot as there. */}
				<Pressable
					style={styles.explore}
					onPress={() =>
						void openPlace(
							[],
							`/${city ? "city" : "community"}/${place.slug}`,
							"messages",
						)
					}
					accessibilityRole="button"
				>
					<Text style={styles.exploreTxt}>
						{city ? "Explore this city ›" : "Explore this neighborhood ›"}
					</Text>
				</Pressable>
			</View>
		</View>
	);
}

function Figure({ value, label }: { value: string; label: string }) {
	return (
		<View style={styles.figure}>
			<Text
				style={styles.figureValue}
				numberOfLines={1}
				adjustsFontSizeToFit
				minimumFontScale={0.7}
			>
				{value}
			</Text>
			<Text style={styles.figureLabel} numberOfLines={1}>
				{label}
			</Text>
		</View>
	);
}

function Choice({
	label,
	glyph,
	tone,
	on,
	onPress,
}: {
	label: string;
	glyph: string;
	tone: "like" | "maybe" | "pass" | "note";
	on: boolean;
	onPress: () => void;
}) {
	return (
		<Pressable
			style={[
				styles.choice,
				on &&
					(tone === "like"
						? styles.choiceLike
						: tone === "maybe"
							? styles.choiceMaybe
							: tone === "pass"
								? styles.choicePass
								: styles.choiceNote),
			]}
			onPress={onPress}
			accessibilityRole="button"
			accessibilityState={{ selected: on }}
		>
			{/* The heart is red chosen or not, as on the page (phase914). */}
			<Text
				style={[
					styles.choiceGlyph,
					tone === "like" && styles.heart,
					on && (tone === "note" || tone === "maybe") && styles.noteOn,
				]}
			>
				{glyph}
			</Text>
			<Text
				style={[
					styles.choiceTxt,
					on && tone === "like" && styles.heart,
					on && (tone === "note" || tone === "maybe") && styles.noteOn,
				]}
				numberOfLines={1}
				adjustsFontSizeToFit
				minimumFontScale={0.8}
			>
				{label}
			</Text>
		</Pressable>
	);
}

/**
 * The foot of a buyer's own page: the answers counted, and one button that
 * tells the agent. Each answer was saved as it was given; the button is the
 * moment the agent hears of them, and comes back when an answer changes.
 */
function SendAnswers({
	agentFirst,
	verdicts,
	unsent,
	sentBefore,
	onSend,
}: {
	agentFirst: string;
	verdicts: (BuyerVerdict | null)[];
	unsent: boolean;
	sentBefore: boolean;
	onSend: () => Promise<boolean>;
}) {
	const [state, setState] = useState<"idle" | "sending" | "failed">("idle");
	const [sentHere, setSentHere] = useState(false);
	const count = (v: BuyerVerdict) => verdicts.filter((x) => x === v).length;
	const answered = verdicts.filter((v) => v !== null).length;
	const stale = unsent && (sentBefore || sentHere);
	const submit = async () => {
		setState("sending");
		const ok = await onSend();
		if (ok) setSentHere(true);
		setState(ok ? "idle" : "failed");
	};
	return (
		<View style={styles.send}>
			<Text style={styles.sendTitle}>Your shortlist</Text>
			<Text style={styles.sub}>
				{answered === 0
					? `Tap Like, Maybe or Not for us on the communities above, then send them to ${agentFirst}.`
					: `${count("like")} liked · ${count("maybe")} maybe · ${count("pass")} not for us`}
			</Text>
			{!unsent ? (
				<View style={styles.sent}>
					<Text style={styles.sentTxt}>Sent to {agentFirst}</Text>
				</View>
			) : (
				<Pressable
					style={[
						styles.explore,
						(answered === 0 || state === "sending") && styles.dim,
					]}
					onPress={submit}
					disabled={answered === 0 || state === "sending"}
					accessibilityRole="button"
				>
					<Text style={styles.exploreTxt}>
						{stale
							? `Send my changes to ${agentFirst}`
							: `Send my shortlist to ${agentFirst}`}
					</Text>
				</Pressable>
			)}
			{state === "failed" ? (
				<Text style={styles.failed}>
					That didn’t go through. Please try again.
				</Text>
			) : null}
		</View>
	);
}

const styles = StyleSheet.create({
	fill: { flex: 1 },
	screen: { flex: 1, backgroundColor: colors.bg },
	center: { flex: 1, alignItems: "center", justifyContent: "center" },
	/** Over a preview: whose view it is. */
	band: {
		backgroundColor: explore.posBg,
		paddingHorizontal: 20,
		paddingVertical: 8,
	},
	bandTxt: {
		...textStyles.footnote,
		fontSize: 13,
		fontWeight: "600",
		color: colors.accent,
		textAlign: "center",
	},
	body: { paddingHorizontal: 20, paddingBottom: 48 },
	bodyUnderBand: { paddingTop: 10 },
	sub: { ...textStyles.footnote, color: colors.ink2 },
	agent: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		marginTop: 4,
	},
	agentText: { flex: 1, minWidth: 0 },
	agentName: { ...textStyles.headline, color: colors.ink },
	face: { backgroundColor: colors.surface2 },
	faceEmpty: { alignItems: "center", justifyContent: "center" },
	faceTxt: { fontWeight: "700", color: colors.accent },
	reach: { flexDirection: "row", gap: 8, marginTop: 12, marginBottom: 14 },
	pill: {
		flex: 1,
		borderWidth: 1.5,
		borderColor: colors.accent,
		borderRadius: radii.pill,
		height: 44,
		alignItems: "center",
		justifyContent: "center",
	},
	pillTxt: { ...textStyles.footnote, fontWeight: "600", color: colors.accent },
	pillFirst: { flex: 1.6, backgroundColor: colors.accent },
	pillFirstTxt: { color: colors.onCard },
	note: {
		...textStyles.body,
		color: colors.ink,
		lineHeight: 25,
		marginTop: 10,
	},
	criteria: { ...textStyles.footnote, color: colors.ink2, marginTop: 10 },
	card: {
		marginTop: 20,
		borderRadius: radii.tile + 4,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		overflow: "hidden",
		backgroundColor: colors.surface,
	},
	cover: { width: "100%", backgroundColor: colors.surface2 },
	cardBody: { padding: 14 },
	name: {
		...textStyles.title2,
		fontSize: 22,
		lineHeight: 27,
		color: colors.ink,
	},
	reason: {
		flexDirection: "row",
		alignItems: "flex-start",
		gap: 8,
		backgroundColor: colors.surface2,
		borderRadius: 10,
		padding: 10,
		marginTop: 10,
	},
	reasonTxt: { ...textStyles.footnote, color: colors.ink, flex: 1 },
	figures: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
	figure: {
		flexGrow: 1,
		flexBasis: "40%",
		minWidth: 0,
		backgroundColor: colors.surface2,
		borderRadius: 8,
		paddingHorizontal: 10,
		paddingVertical: 6,
	},
	// 15 bold as the web's tiles, so a price range fits a third of the card.
	figureValue: {
		...textStyles.footnote,
		fontWeight: "700",
		color: colors.ink,
	},
	figureLabel: { ...textStyles.note, color: colors.ink2 },
	explore: {
		marginTop: 14,
		borderRadius: radii.btn,
		backgroundColor: colors.accent,
		paddingVertical: 12,
		alignItems: "center",
	},
	exploreTxt: { ...textStyles.headline, color: colors.onCard },
	homesBtn: {
		marginTop: 12,
		minHeight: 48,
		borderRadius: radii.btn,
		borderWidth: 1.5,
		borderColor: colors.accent,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 12,
	},
	homesTxt: { ...textStyles.headline, color: colors.accent },
	homesNone: { ...textStyles.footnote, color: colors.ink2, marginTop: 12 },
	home: {
		flexDirection: "row",
		gap: 10,
		paddingVertical: 10,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
		marginTop: 8,
	},
	homePhoto: {
		width: 84,
		height: 64,
		borderRadius: 8,
		backgroundColor: colors.surface2,
	},
	homeText: { flex: 1, minWidth: 0, gap: 1 },
	homePrice: { ...textStyles.headline, color: colors.ink },
	newTag: { fontSize: 12, fontWeight: "700", color: colors.accent },
	office: { ...textStyles.caption, textTransform: "none", color: colors.ink3 },
	choices: { flexDirection: "row", gap: 8, marginTop: 14 },
	choice: {
		flex: 1,
		minHeight: 56,
		borderRadius: radii.tile,
		borderWidth: 1.5,
		borderColor: colors.border,
		alignItems: "center",
		justifyContent: "center",
		gap: 2,
	},
	choiceLike: { borderColor: redline.saved, backgroundColor: "#FDECEE" },
	choiceMaybe: { borderColor: colors.accent, backgroundColor: "#E2EDE7" },
	reasons: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
	reasonChip: {
		minHeight: 36,
		paddingHorizontal: 12,
		borderRadius: radii.pill,
		borderWidth: 1.5,
		borderColor: colors.border,
		justifyContent: "center",
	},
	reasonOn: { borderColor: colors.ink, backgroundColor: colors.ink },
	reasonChipTxt: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.ink,
	},
	reasonOnTxt: { color: colors.bg },
	nameRow: { flexDirection: "row", alignItems: "center", gap: 8 },
	nameText: { flexShrink: 1 },
	number: {
		minWidth: 24,
		height: 24,
		borderRadius: 12,
		paddingHorizontal: 4,
		backgroundColor: colors.accent,
		alignItems: "center",
		justifyContent: "center",
	},
	basis: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.accent,
		marginTop: 4,
	},
	freshTag: { ...textStyles.footnote, fontWeight: "700", color: colors.accent },
	map: {
		height: 320,
		marginTop: 8,
		borderRadius: radii.tile,
		overflow: "hidden",
	},
	pin: {
		width: 28,
		height: 28,
		borderRadius: 14,
		borderWidth: 2,
		borderColor: colors.bg,
		backgroundColor: colors.accent,
		alignItems: "center",
		justifyContent: "center",
	},
	pinTxt: { fontSize: 13, fontWeight: "700", color: colors.bg },
	send: {
		marginTop: 28,
		borderRadius: radii.tile + 4,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		padding: 16,
	},
	sendTitle: { ...textStyles.headline, color: colors.ink, marginBottom: 4 },
	sent: {
		marginTop: 14,
		borderRadius: radii.btn,
		backgroundColor: "#E2EDE7",
		paddingVertical: 12,
		alignItems: "center",
	},
	sentTxt: { ...textStyles.footnote, fontWeight: "700", color: colors.accent },
	dim: { opacity: 0.4 },
	failed: { ...textStyles.footnote, color: redline.saved, marginTop: 8 },
	choicePass: { borderColor: colors.ink, backgroundColor: colors.surface2 },
	choiceNote: { borderColor: colors.accent },
	choiceGlyph: { fontSize: 19, color: colors.ink },
	choiceTxt: { ...textStyles.footnote, fontWeight: "600", color: colors.ink },
	heart: { color: redline.saved },
	noteOn: { color: colors.accent },
	noteBox: { marginTop: 10, gap: 8 },
	noteInput: {
		...textStyles.body,
		color: colors.ink,
		backgroundColor: colors.surface2,
		borderRadius: 10,
		padding: 10,
		minHeight: 70,
	},
	noteSave: {
		alignSelf: "flex-end",
		backgroundColor: colors.accent,
		borderRadius: radii.pill,
		paddingHorizontal: 16,
		height: 36,
		justifyContent: "center",
	},
	noteSaveTxt: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.onCard,
	},
	savedNote: { ...textStyles.footnote, color: colors.ink, marginTop: 10 },
});
