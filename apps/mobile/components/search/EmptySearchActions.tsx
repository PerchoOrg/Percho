/**
 * Under an empty search (phase507), for everyone — the owner ruled out
 * telling buyers and agents apart here (2026-12-01). The app says
 * "community" throughout, never "neighborhood".
 *
 *   "Request this community" — one tap; then "Requested ✓" for those words.
 *     No promise of when: nothing makes a Spotlight on a clock yet.
 *   "Take photos or videos of <community>" — named for what you do first
 *     (phase510; owner: 「要生动具体一点 make a new spotlight take some
 *     photos」, then 「photo or video」). An agent's become their Spotlight;
 *     anyone else's are material for Percho's own video, sent from
 *     `/contribute` (phase516). The line under it speaks to the agent for
 *     everyone (phase554; owner: 「要从agent角度讲benefit」) — `/contribute`
 *     itself says what a buyer's material is for. The community is named
 *     when the server is sure which one the words meant.
 *
 * When the server says the words were a CITY (phase508; owner: 「有可能是
 * city？ 要确认好了」) the button reads "Request this city" and the camera
 * button is gone — a Spotlight is one community, never a whole city.
 *
 * Which community, and where (phase625). A request used to be the typed
 * words alone; "rivewalk" arrived on 2026-12-02 and several communities
 * around Atlanta carry that name. Owner, 2026-12-03: ask before sending,
 * 「maybe show some pin on the map to be safe」, and 「request new must sign
 * up and log in first」. So:
 *
 *   · the server's candidates are listed — "Which one do you mean?" — and
 *     the search map pins each one. A row picks it; the request carries it.
 *     A candidate that already has a film opens that film instead.
 *   · "None of these", or no candidate at all, goes to the map: the sheet
 *     becomes `RequestPinPanel` and the requester moves the map under a
 *     fixed pin. The point goes with the request; it may also go without.
 *   · every way of sending asks a signed-out user to sign in first. `/auth`
 *     closes back onto this search, words and candidates as they were.
 *
 * The address lookup (phase977) draws the same two buttons under a home
 * whose community has no film, or that is in none (owner: 「给request/spotlight
 * 选项和搜不到一致」). There the place is already known — `known` — so nothing
 * is asked: the request goes with that community, or with the home's point.
 */
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { SPOTLIGHT } from "../../lib/agent/words";
import { haptics } from "../../lib/haptics";
import { Alert } from "../../lib/lang/alert";
import { openPlace } from "../../lib/place/open-card";
import {
	type RequestWhere,
	requestCommunity,
	takePhotosRoute,
} from "../../lib/search/empty-actions";
import type { SearchCandidate } from "../../lib/search/search-dto";
import { useAgentStore } from "../../state/agent";
import { useAuthStore } from "../../state/auth";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { CameraGlyph } from "../CameraGlyph";
import { Text } from "../Text";

/**
 * Sends one request. A signed-out user is taken to sign in instead and
 * nothing is sent — they tap again when they are back.
 */
function useSendRequest(q: string, onRequested: () => void) {
	const session = useAuthStore((s) => s.session);
	const [sending, setSending] = useState(false);
	/** False (and on the way to `/auth`) when there is no account yet. */
	const signedIn = () => {
		if (session) return true;
		router.push("/auth");
		return false;
	};
	const send = async (where?: RequestWhere) => {
		if (sending || !signedIn()) return;
		setSending(true);
		const ok = await requestCommunity(q, where);
		setSending(false);
		if (!ok) {
			Alert.alert("Couldn’t send the request", "Please try again.");
			return;
		}
		haptics.press();
		onRequested();
	};
	return { sending, send, signedIn };
}

export function EmptySearchActions({
	query,
	placeKind,
	placeName,
	placeCommunityId,
	candidates,
	picked,
	onPick,
	onPlacePin,
	requested,
	onRequested,
	known,
	side = false,
}: {
	query: string;
	placeKind?: "city" | "community";
	/** The one community the words meant, when the server is sure. */
	placeName?: string;
	placeCommunityId?: string;
	candidates: SearchCandidate[];
	/** The candidate chosen, here or on the map. */
	picked: string | null;
	onPick: (id: string | null) => void;
	/** "None of these": the sheet hands over to `RequestPinPanel`. */
	onPlacePin: () => void;
	requested: boolean;
	onRequested: () => void;
	/** Where the request goes, already known (the address lookup): nothing is asked. */
	known?: RequestWhere;
	/**
	 * The two buttons side by side (phase981; owner, on the address lookup:
	 * 「下面两个button并列」), the camera's shorter words, the line under both.
	 */
	side?: boolean;
}) {
	const isCity = placeKind === "city";
	const q = query.trim();
	const session = useAuthStore((s) => s.session);
	const agentFor = useAgentStore((s) => s.userId);
	const agent = useAgentStore((s) => s.agent);
	const isAgent = !!session && agentFor === session.user.id && !!agent;

	const { sending, send, signedIn } = useSendRequest(q, onRequested);
	const choice = candidates.find((c) => c.id === picked && !c.slug);
	const asks = !known && !isCity && !requested && candidates.length > 0;
	// The camera button knows the community once the requester has said it.
	const shootName = placeName ?? choice?.name;
	const shootCommunityId = placeCommunityId ?? choice?.id;

	const spotlightLine = isAgent
		? `Turn them into a ${SPOTLIGHT.one} with your name on it`
		: `Agents: turn them into a ${SPOTLIGHT.one} with your name on it`;

	const request = () => {
		if (requested) return;
		if (known) void send(known);
		else if (isCity) void send();
		else if (choice) void send({ communityId: choice.id });
		else if (signedIn()) onPlacePin();
	};

	return (
		<View style={styles.box}>
			{asks && (
				<View style={styles.asks}>
					<Text style={styles.asksTitle}>Which one do you mean?</Text>
					{candidates.map((c) => {
						const on = c.id === choice?.id;
						return (
							<Pressable
								key={c.id}
								style={[styles.cand, on && styles.candOn]}
								onPress={() =>
									c.slug
										? void openPlace([], `/community/${c.slug}`, "search")
										: onPick(on ? null : c.id)
								}
								accessibilityRole="button"
								accessibilityState={{ selected: on }}
							>
								<View style={styles.candText}>
									<Text style={styles.candName} numberOfLines={1}>
										{c.name}
									</Text>
									<Text style={styles.candSub} numberOfLines={1}>
										{[c.city, c.slug ? "Watch its tour" : null]
											.filter(Boolean)
											.join(" · ") || "Community"}
									</Text>
								</View>
								<Text style={[styles.candMark, on && styles.candMarkOn]}>
									{c.slug ? "›" : on ? "✓" : ""}
								</Text>
							</Pressable>
						);
					})}
					<Pressable
						style={styles.cand}
						onPress={() => {
							if (signedIn()) onPlacePin();
						}}
						accessibilityRole="button"
					>
						<View style={styles.candText}>
							<Text style={styles.candName}>None of these</Text>
							<Text style={styles.candSub}>Show us where it is on the map</Text>
						</View>
						<Text style={styles.candMark}>›</Text>
					</Pressable>
				</View>
			)}
			<View style={side ? styles.sideRow : styles.stack}>
				<Pressable
					style={[
						styles.btn,
						styles.primary,
						side && styles.half,
						(requested || (asks && !choice)) && styles.doneBtn,
					]}
					onPress={request}
					disabled={requested || sending || (asks && !choice)}
					accessibilityRole="button"
				>
					<Text
						style={[
							styles.label,
							styles.primaryLabel,
							(requested || (asks && !choice)) && styles.doneLabel,
						]}
						numberOfLines={side ? 2 : 1}
					>
						{requested
							? "Requested ✓"
							: sending
								? "Sending…"
								: isCity
									? "Request this city"
									: choice
										? `Request ${choice.name}`
										: known && placeName
											? `Request ${placeName}`
											: "Request this community"}
					</Text>
				</Pressable>
				{isCity ? null : (
					<Pressable
						style={[styles.btn, styles.secondary, side && styles.half]}
						onPress={() =>
							router.push(
								takePhotosRoute({
									signedIn: !!session,
									agent: isAgent,
									q,
									communityId: shootCommunityId,
									name: shootName,
								}),
							)
						}
						accessibilityRole="button"
					>
						<View style={styles.shootRow}>
							<CameraGlyph />
							<Text
								style={[styles.label, styles.secondaryLabel, styles.shootLabel]}
							>
								{side
									? "Take photos or videos"
									: `Take photos or videos of ${shootName ?? "this community"}`}
							</Text>
						</View>
						{side ? null : <Text style={styles.shootSub}>{spotlightLine}</Text>}
					</Pressable>
				)}
			</View>
			{side && !isCity ? (
				<Text style={styles.shootSub}>{spotlightLine}</Text>
			) : null}
		</View>
	);
}

/**
 * The sheet while the requester shows where the community is (phase625).
 * The map above carries a fixed pin at its centre; `pinAt` reads the point
 * under it at the moment of sending.
 */
export function RequestPinPanel({
	query,
	pinAt,
	onRequested,
	onBack,
}: {
	query: string;
	pinAt: () => Promise<{ lat: number; lng: number } | null>;
	onRequested: () => void;
	onBack: () => void;
}) {
	const q = query.trim();
	const { sending, send } = useSendRequest(q, onRequested);
	const sendPin = async () => {
		const pin = await pinAt();
		await send(pin ? { pin } : undefined);
	};
	return (
		<View style={styles.box}>
			<Text style={styles.asksTitle}>{`Where is "${q}"?`}</Text>
			<Text style={styles.pinSub}>
				Move the map until the pin sits on it. Close is good enough.
			</Text>
			<Pressable
				style={[styles.btn, styles.primary]}
				onPress={sendPin}
				disabled={sending}
				accessibilityRole="button"
			>
				<Text style={[styles.label, styles.primaryLabel]}>
					{sending ? "Sending…" : "Send request"}
				</Text>
			</Pressable>
			<View style={styles.pinLinks}>
				<Pressable onPress={onBack} hitSlop={10} accessibilityRole="button">
					<Text style={styles.pinLink}>Back</Text>
				</Pressable>
				<Pressable
					onPress={() => void send()}
					disabled={sending}
					hitSlop={10}
					accessibilityRole="button"
				>
					<Text style={styles.pinLink}>Send without a location</Text>
				</Pressable>
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	box: { gap: 10, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16 },
	asks: { gap: 8 },
	asksTitle: { ...textStyles.body, fontWeight: "700", color: colors.ink },
	cand: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		borderWidth: 1,
		borderColor: colors.border,
		borderRadius: radii.tile,
		paddingVertical: 10,
		paddingHorizontal: 14,
	},
	candOn: { borderColor: colors.cta, borderWidth: 2, paddingHorizontal: 13 },
	candText: { flex: 1 },
	candName: { ...textStyles.body, fontWeight: "600", color: colors.ink },
	candSub: { ...textStyles.caption, color: colors.ink2, marginTop: 1 },
	candMark: {
		...textStyles.body,
		width: 16,
		textAlign: "center",
		color: colors.ink2,
	},
	candMarkOn: { color: colors.cta, fontWeight: "700" },
	pinSub: { ...textStyles.caption, color: colors.ink2 },
	pinLinks: {
		flexDirection: "row",
		justifyContent: "space-between",
		paddingTop: 2,
	},
	pinLink: { ...textStyles.caption, color: colors.cta, fontWeight: "600" },
	btn: {
		borderRadius: radii.pill,
		paddingVertical: 12,
		alignItems: "center",
	},
	primary: { backgroundColor: colors.cta },
	stack: { gap: 10 },
	sideRow: { flexDirection: "row", gap: 10, alignItems: "stretch" },
	half: { flex: 1, justifyContent: "center", paddingHorizontal: 10 },
	secondary: {
		borderWidth: 1,
		borderColor: colors.cta,
		paddingHorizontal: 16,
		borderRadius: radii.tile,
	},
	shootRow: { flexDirection: "row", alignItems: "center", gap: 8 },
	// A long community name wraps beside the camera instead of running off.
	shootLabel: { flexShrink: 1, textAlign: "center" },
	shootSub: {
		...textStyles.caption,
		color: colors.ink2,
		marginTop: 2,
		textAlign: "center",
	},
	doneBtn: { backgroundColor: colors.border },
	label: { ...textStyles.body, fontWeight: "600" },
	primaryLabel: { color: "#FFFFFF" },
	secondaryLabel: { color: colors.cta },
	doneLabel: { color: colors.ink },
});
