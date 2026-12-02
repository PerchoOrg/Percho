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
 *     `/contribute` (phase516). The line under it says which; signed out,
 *     it speaks to the agent (phase554; owner: 「要从agent角度讲benefit」) —
 *     sign-in and "agent or buyer?" come next. The community is named when
 *     the server is sure which one the words meant.
 *
 * When the server says the words were a CITY (phase508; owner: 「有可能是
 * city？ 要确认好了」) the button reads "Request this city" and the camera
 * button is gone — a Spotlight is one community, never a whole city.
 */
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { SPOTLIGHT } from "../../lib/agent/words";
import { haptics } from "../../lib/haptics";
import {
	requestCommunity,
	takePhotosRoute,
} from "../../lib/search/empty-actions";
import { useAgentStore } from "../../state/agent";
import { useAuthStore } from "../../state/auth";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

export function EmptySearchActions({
	query,
	placeKind,
	placeName,
	placeCommunityId,
}: {
	query: string;
	placeKind?: "city" | "community";
	/** The one community the words meant, when the server is sure. */
	placeName?: string;
	placeCommunityId?: string;
}) {
	const isCity = placeKind === "city";
	const q = query.trim();
	const session = useAuthStore((s) => s.session);
	const agentFor = useAgentStore((s) => s.userId);
	const agent = useAgentStore((s) => s.agent);
	const isAgent = !!session && agentFor === session.user.id && !!agent;

	const [requested, setRequested] = useState<string | null>(null);
	const [sending, setSending] = useState(false);
	const done = requested === q.toLowerCase();

	const request = async () => {
		if (done || sending) return;
		setSending(true);
		const ok = await requestCommunity(q);
		setSending(false);
		if (!ok) {
			Alert.alert("Couldn’t send the request", "Please try again.");
			return;
		}
		haptics.press();
		setRequested(q.toLowerCase());
	};

	return (
		<View style={styles.box}>
			<Pressable
				style={[styles.btn, styles.primary, done && styles.doneBtn]}
				onPress={request}
				disabled={done || sending}
				accessibilityRole="button"
			>
				<Text
					style={[styles.label, styles.primaryLabel, done && styles.doneLabel]}
				>
					{done
						? "Requested ✓"
						: sending
							? "Sending…"
							: isCity
								? "Request this city"
								: "Request this community"}
				</Text>
			</Pressable>
			{isCity ? null : (
				<Pressable
					style={[styles.btn, styles.secondary]}
					onPress={() =>
						router.push(
							takePhotosRoute({
								signedIn: !!session,
								agent: isAgent,
								q,
								communityId: placeCommunityId,
								name: placeName,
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
							{`Take photos or videos of ${placeName ?? "this community"}`}
						</Text>
					</View>
					<Text style={styles.shootSub}>
						{isAgent
							? `Turn them into a ${SPOTLIGHT.one} with your name on it`
							: session
								? "Help Percho make its video"
								: `Agents: turn them into a ${SPOTLIGHT.one} with your name on it`}
					</Text>
				</Pressable>
			)}
		</View>
	);
}

/** Phosphor's "camera" outline, drawn at the label's size. */
function CameraGlyph() {
	return (
		<Svg width={20} height={20} viewBox="0 0 256 256" fill="none">
			<Path
				d="M208 208H48a16 16 0 0 1-16-16V80a16 16 0 0 1 16-16h32l16-24h64l16 24h32a16 16 0 0 1 16 16v112a16 16 0 0 1-16 16Z"
				stroke={colors.cta}
				strokeWidth={20}
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
			<Circle cx={128} cy={132} r={36} stroke={colors.cta} strokeWidth={20} />
		</Svg>
	);
}

const styles = StyleSheet.create({
	box: { gap: 10, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16 },
	btn: {
		borderRadius: radii.pill,
		paddingVertical: 12,
		alignItems: "center",
	},
	primary: { backgroundColor: colors.cta },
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
