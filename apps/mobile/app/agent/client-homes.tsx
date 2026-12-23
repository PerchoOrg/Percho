/**
 * Homes to send a client, from the ＋ of their page (phase1172; owner,
 * 2026-12-22: 「这里应该允许能分享房子本身」, then 「做」 on
 * `/demos/client-chat-v2`, item 5).
 *
 * It opens on the homes for sale where the client put a heart, the newest
 * listed first — with no heart yet, in every community of their lists. The box
 * over them takes an address or a portal's link, as Search does, and offers the
 * house when it is one the app has a page for. Each home ticked goes into the
 * conversation as its own card.
 *
 * Every home is said as the listing has it, with its brokerage and FMLS number
 * beside it and FMLS's terms under the list.
 */
import type { MessageHome } from "@percho/shared/messages";
import { greetingName } from "@percho/shared/picks";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
	ActivityIndicator,
	Alert,
	Image,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FmlsDisclosure } from "../../components/FmlsDisclosure";
import { ui } from "../../components/agent/picks/flow-ui";
import { homeWords } from "../../components/messages/HomeCard";
import { PageBar } from "../../components/page-bar/PageBar";
import { getClientHomes, sendToClient } from "../../lib/agent/api";
import { fetchLookup } from "../../lib/lookup/api";
import { makeUuid } from "../../lib/uuid";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/** Homes sent at once, at most: each is a card of its own. */
const HOMES_MAX = 5;

export default function ClientHomesScreen() {
	const { id, name } = useLocalSearchParams<{ id: string; name: string }>();
	const insets = useSafeAreaInsets();
	const who = greetingName(name ?? "");
	const [offered, setOffered] = useState<{
		homes: MessageHome[];
		liked: boolean;
	} | null>(null);
	const [query, setQuery] = useState("");
	/** The house the box's words are of: being looked up, none, or the home. */
	const [found, setFound] = useState<MessageHome | "looking" | "none" | null>(
		null,
	);
	const [ticked, setTicked] = useState<MessageHome[]>([]);
	const [busy, setBusy] = useState(false);
	/** A home's message keeps its id: sent again after a failure, it is the same one. */
	const messageIds = useRef(new Map<string, string>());

	useEffect(() => {
		let live = true;
		void getClientHomes(id).then((r) => {
			if (live) setOffered(r.ok ? r.data : { homes: [], liked: false });
		});
		return () => {
			live = false;
		};
	}, [id]);

	const look = async () => {
		const q = query.trim();
		if (!q) return setFound(null);
		setFound("looking");
		const r = await fetchLookup(q, "agent", false, true);
		const h = r?.home;
		setFound(
			h
				? {
						id: h.id,
						photo: h.photo,
						price: h.price,
						beds: h.beds,
						baths: h.baths,
						sqft: h.sqft,
						address: h.address,
						community: r.community?.name ?? null,
						office: h.office,
						mls: h.mls,
					}
				: "none",
		);
	};

	const toggle = (home: MessageHome) =>
		setTicked((now) =>
			now.some((h) => h.id === home.id)
				? now.filter((h) => h.id !== home.id)
				: now.length >= HOMES_MAX
					? now
					: [...now, home],
		);

	const send = async () => {
		setBusy(true);
		for (const home of ticked) {
			const messageId = messageIds.current.get(home.id) ?? makeUuid();
			messageIds.current.set(home.id, messageId);
			const r = await sendToClient(id, {
				id: messageId,
				body: "",
				listingId: home.id,
			});
			if (!r.ok) {
				setBusy(false);
				Alert.alert("Couldn’t send it", "Please try again.");
				return;
			}
		}
		router.back();
	};

	const row = (home: MessageHome) => (
		<HomeRow
			key={home.id}
			home={home}
			on={ticked.some((h) => h.id === home.id)}
			onPress={() => toggle(home)}
		/>
	);
	const lookedUp = typeof found === "object" && found !== null ? found : null;
	const rest = (offered?.homes ?? []).filter((h) => h.id !== lookedUp?.id);
	const n = ticked.length;

	return (
		<View style={styles.screen}>
			<PageBar onBack={() => router.back()} title="Homes" collapsed />
			<ScrollView
				contentContainerStyle={styles.body}
				keyboardShouldPersistTaps="handled"
				keyboardDismissMode="on-drag"
			>
				<TextInput
					style={styles.box}
					value={query}
					onChangeText={(text) => {
						setQuery(text);
						if (!text.trim()) setFound(null);
					}}
					onSubmitEditing={() => void look()}
					placeholder="Address or a home link"
					placeholderTextColor={colors.ink3}
					autoCorrect={false}
					autoCapitalize="words"
					clearButtonMode="while-editing"
					returnKeyType="search"
				/>
				{found === "looking" ? (
					<ActivityIndicator style={styles.wait} color={colors.ink3} />
				) : found === "none" ? (
					<Text style={styles.none}>
						Percho has no home for sale at that address.
					</Text>
				) : lookedUp ? (
					row(lookedUp)
				) : null}

				{offered === null ? (
					<ActivityIndicator style={styles.wait} color={colors.ink3} />
				) : rest.length > 0 ? (
					<>
						<Text style={styles.head}>
							{offered.liked
								? `For sale where ${who} liked`
								: `For sale in ${who}’s picks`}
						</Text>
						{rest.map(row)}
					</>
				) : lookedUp || found === "none" ? null : (
					<Text style={styles.none}>
						{`No homes for sale in ${who}’s picks right now.`}
					</Text>
				)}
				{lookedUp || rest.length > 0 ? (
					<FmlsDisclosure variant="results" style={styles.fmls} />
				) : null}
			</ScrollView>
			<View style={[ui.foot, { paddingBottom: insets.bottom + 12 }]}>
				<Pressable
					style={[ui.cta, (n === 0 || busy) && ui.ctaOff]}
					onPress={() => void send()}
					disabled={n === 0 || busy}
					accessibilityRole="button"
				>
					{busy ? (
						<ActivityIndicator color={colors.onCard} />
					) : (
						<Text style={ui.ctaTxt}>
							{n === 0 ? "Send" : `Send ${n} ${n === 1 ? "home" : "homes"}`}
						</Text>
					)}
				</Pressable>
			</View>
		</View>
	);
}

function HomeRow({
	home,
	on,
	onPress,
}: { home: MessageHome; on: boolean; onPress: () => void }) {
	const w = homeWords(home);
	return (
		<Pressable
			style={({ pressed }) => [styles.row, pressed && styles.down]}
			onPress={onPress}
			accessibilityRole="checkbox"
			accessibilityState={{ checked: on }}
		>
			{home.photo ? (
				<Image source={{ uri: home.photo }} style={styles.photo} />
			) : (
				<View style={styles.photo} />
			)}
			<View style={styles.text}>
				{w.price ? <Text style={styles.price}>{w.price}</Text> : null}
				{w.figures ? <Text style={styles.line}>{w.figures}</Text> : null}
				{w.where ? (
					<Text style={styles.line} numberOfLines={1}>
						{w.where}
					</Text>
				) : null}
				{w.courtesy ? (
					<Text style={styles.courtesy} numberOfLines={1}>
						{w.courtesy}
					</Text>
				) : null}
			</View>
			<View style={[styles.tick, on && styles.tickOn]}>
				{on ? <Text style={styles.check}>✓</Text> : null}
			</View>
		</Pressable>
	);
}

const TICK = 26;

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	body: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 24 },
	box: {
		...textStyles.body,
		color: colors.ink,
		backgroundColor: colors.surface2,
		borderRadius: 22,
		minHeight: 44,
		paddingHorizontal: 16,
		marginBottom: 6,
	},
	wait: { marginTop: 22 },
	none: {
		...textStyles.footnote,
		color: colors.ink2,
		textAlign: "center",
		marginTop: 22,
	},
	head: {
		...textStyles.footnote,
		color: colors.ink3,
		marginTop: 16,
		marginBottom: 2,
	},
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 10,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
	},
	down: { opacity: 0.7 },
	photo: {
		width: 76,
		height: 60,
		borderRadius: 10,
		backgroundColor: colors.surface2,
	},
	text: { flex: 1, minWidth: 0 },
	price: { ...textStyles.headline, color: colors.ink },
	line: { ...textStyles.footnote, color: colors.ink2, marginTop: 1 },
	courtesy: {
		...textStyles.note,
		fontSize: 11,
		color: colors.ink3,
		marginTop: 3,
	},
	tick: {
		width: TICK,
		height: TICK,
		borderRadius: TICK / 2,
		borderWidth: 2,
		borderColor: colors.border,
		alignItems: "center",
		justifyContent: "center",
	},
	tickOn: { borderColor: colors.accent, backgroundColor: colors.accent },
	check: {
		color: colors.onCard,
		fontSize: 14,
		lineHeight: 18,
		fontWeight: "700",
	},
	fmls: { paddingTop: 16 },
});
