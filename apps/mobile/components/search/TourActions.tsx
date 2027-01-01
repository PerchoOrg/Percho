/**
 * What can be done about a place with no video tour (phase507), for everyone —
 * the owner ruled out telling buyers and agents apart here (2026-12-01).
 *
 *   "Ask us to make one" — one tap; then "Asked ✓". No promise of when:
 *     nothing makes a tour on a clock yet.
 *   "Make it yourself" — an agent's photos or videos become their Spotlight;
 *     anyone else's are material for Percho's own video, sent from
 *     `/contribute` (phase516). The line under the two speaks to the agent for
 *     everyone (phase554; owner: 「要从agent角度讲benefit」).
 *
 * The words are phase1500's. Until then they were "Request this community" and
 * "Take photos or videos of …"; the owner on "New request" and "New Spotlight",
 * 2026-12-30: 「有点生硬 说点人容易理解的？」, then 「做」 on
 * `/demos/agent-first-screen-v3`. "Video tour", as the welcome page says it.
 *
 * A city has the first alone (phase508): a Spotlight is one community, never a
 * whole city.
 *
 * Which place, and where (phase625). A request used to be the typed words
 * alone; "rivewalk" arrived on 2026-12-02 and several communities around
 * Atlanta carry that name. Owner, 2026-12-03: ask before sending, 「maybe show
 * some pin on the map to be safe」, and 「request new must sign up and log in
 * first」. So a request goes with the community, or with a point: where neither
 * is known, asking opens `RequestPinPanel` and the requester moves the map
 * under a fixed pin (it may also go without). Every way of sending asks a
 * signed-out user to sign in first; `/auth` closes back onto this search.
 *
 * On the cards of a search (`NoTourCard`), and under a home looked up by its
 * address whose community has no film, or that is in none (phase977; owner:
 * 「给request/spotlight 选项和搜不到一致」).
 */
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useIsAgent } from "../../hooks/use-is-agent";
import { haptics } from "../../lib/haptics";
import { Alert } from "../../lib/lang/alert";
import {
	type RequestWhere,
	requestCommunity,
	takePhotosRoute,
} from "../../lib/search/empty-actions";
import { useAuthStore } from "../../state/auth";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";

/**
 * Sends one request. A signed-out user is taken to sign in instead and
 * nothing is sent — they tap again when they are back.
 */
function useSendRequest(
	q: string,
	onRequested: () => void,
	onSignIn?: () => void,
) {
	const session = useAuthStore((s) => s.session);
	const [sending, setSending] = useState(false);
	/** False (and on the way to `/auth`) when there is no account yet. */
	const signedIn = () => {
		if (session) return true;
		onSignIn?.();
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

export function TourActions({
	query,
	name,
	where,
	city = false,
	onPlacePin,
	requested,
	onRequested,
	onSignIn,
}: {
	/** What is asked for, as it is sent. */
	query: string;
	/** The community's name, when it is one we have. */
	name?: string;
	/** The community, or the point. Neither: `onPlacePin` asks where it is. */
	where?: RequestWhere;
	/** A whole city: it goes by its name, and nobody makes it themselves. */
	city?: boolean;
	onPlacePin?: () => void;
	requested: boolean;
	onRequested: () => void;
	/** On the way to sign in: puts away a sheet, which the sign-in would open under. */
	onSignIn?: () => void;
}) {
	const q = query.trim();
	const session = useAuthStore((s) => s.session);
	const isAgent = useIsAgent();
	const { sending, send, signedIn } = useSendRequest(q, onRequested, onSignIn);

	const ask = () => {
		if (where || city || !onPlacePin) void send(where);
		else if (signedIn()) onPlacePin();
	};

	return (
		<View style={styles.actions}>
			<View style={styles.row}>
				<Pressable
					style={[styles.btn, styles.primary, requested && styles.done]}
					onPress={ask}
					disabled={requested || sending}
					accessibilityRole="button"
				>
					<Text
						style={[
							styles.label,
							styles.primaryLabel,
							requested && styles.doneLabel,
						]}
					>
						{requested
							? "Asked ✓"
							: sending
								? "Sending…"
								: "Ask us to make one"}
					</Text>
				</Pressable>
				{city ? null : (
					<Pressable
						style={[styles.btn, styles.secondary]}
						onPress={() =>
							router.push(
								takePhotosRoute({
									signedIn: !!session,
									agent: isAgent,
									q,
									...(where && "communityId" in where
										? { communityId: where.communityId }
										: {}),
									...(name ? { name } : {}),
								}),
							)
						}
						accessibilityRole="button"
					>
						<Text style={[styles.label, styles.secondaryLabel]}>
							Make it yourself
						</Text>
					</Pressable>
				)}
			</View>
			{city ? null : (
				<Text style={styles.why}>
					{isAgent
						? "Your photos or videos, your name on the tour"
						: "Agents: your photos or videos, your name on the tour"}
				</Text>
			)}
		</View>
	);
}

/**
 * The panel under the map while the requester shows where the community is
 * (phase625). The map above carries a fixed pin at its centre; `pinAt` reads
 * the point under it at the moment of sending.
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
		<View style={styles.panel}>
			<Text style={styles.asksTitle}>{`Where is "${q}"?`}</Text>
			<Text style={styles.pinSub}>
				Move the map until the pin sits on it. Close is good enough.
			</Text>
			<Pressable
				style={[styles.send, styles.primary]}
				onPress={sendPin}
				disabled={sending}
				accessibilityRole="button"
			>
				<Text style={[styles.sendLabel, styles.primaryLabel]}>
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
	actions: { gap: 8 },
	row: { flexDirection: "row", gap: 8, alignItems: "stretch" },
	btn: {
		flex: 1,
		minHeight: 42,
		borderRadius: radii.pill,
		paddingVertical: 8,
		paddingHorizontal: 10,
		alignItems: "center",
		justifyContent: "center",
	},
	primary: { backgroundColor: colors.cta },
	secondary: { borderWidth: 1.5, borderColor: colors.cta },
	done: { backgroundColor: colors.border },
	// Two lines where a language needs them: neither button is cut.
	label: { ...textStyles.footnote, fontWeight: "600", textAlign: "center" },
	primaryLabel: { color: "#FFFFFF" },
	secondaryLabel: { color: colors.cta },
	doneLabel: { color: colors.ink },
	why: { ...textStyles.note, color: colors.ink3, textAlign: "center" },
	panel: { gap: 10, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16 },
	asksTitle: { ...textStyles.body, fontWeight: "700", color: colors.ink },
	pinSub: { ...textStyles.caption, color: colors.ink2 },
	pinLinks: {
		flexDirection: "row",
		justifyContent: "space-between",
		paddingTop: 2,
	},
	pinLink: { ...textStyles.caption, color: colors.cta, fontWeight: "600" },
	send: { borderRadius: radii.pill, paddingVertical: 12, alignItems: "center" },
	sendLabel: { ...textStyles.body, fontWeight: "600" },
});
