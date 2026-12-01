/**
 * Under "Nothing matches …" (phase507): isCity
							? "Request this city"
							: "Request this community" and "Make
 * a Spotlight", side by side, for everyone — the owner ruled out telling
 * buyers and agents apart here (2026-12-01). The app says "community"
 * throughout, never "neighborhood".
 *
 * When the server says the words were a CITY (phase508; owner: 「有可能是
 * city？ 要确认好了」) the button reads "Request this city", and there is no
 * Spotlight — a Spotlight is one community, never a whole city.
 *
 * A request is one tap; the button then reads "Requested" for those words.
 * No promise of when — nothing makes the film on a clock yet.
 */
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { SPOTLIGHT } from "../../lib/agent/words";
import { haptics } from "../../lib/haptics";
import {
	requestCommunity,
	spotlightPath,
} from "../../lib/search/empty-actions";
import { useAgentStore } from "../../state/agent";
import { useAuthStore } from "../../state/auth";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

export function EmptySearchActions({
	query,
	placeKind,
}: {
	query: string;
	placeKind?: "city" | "community";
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
						router.push(spotlightPath({ signedIn: !!session, agent: isAgent }))
					}
					accessibilityRole="button"
				>
					<Text style={[styles.label, styles.secondaryLabel]}>
						Make a {SPOTLIGHT.one}
					</Text>
				</Pressable>
			)}
		</View>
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
	secondary: { borderWidth: 1, borderColor: colors.cta },
	doneBtn: { backgroundColor: colors.border },
	label: { ...textStyles.body, fontWeight: "600" },
	primaryLabel: { color: "#FFFFFF" },
	secondaryLabel: { color: colors.cta },
	doneLabel: { color: colors.ink },
});
