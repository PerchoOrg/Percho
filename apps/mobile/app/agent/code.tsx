/**
 * An agent's own code and link (phase1636, `/demos/picks-who-opened-v2` part 5;
 * owner, 2026-12-31, of how others connect people: 「你查一查别的这种 message 的
 * 系统是怎么做的，怎么去 recognize，怎么去建立这个 connection 的」): shown to a
 * client across the table, or passed on as a link. Whoever opens it is in the
 * agent's Messages from there, before any list is sent.
 */
import { router } from "expo-router";
import { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Face } from "../../components/Face";
import { ui } from "../../components/agent/picks/flow-ui";
import { PageBar } from "../../components/page-bar/PageBar";
import { agentLink, qrRuns } from "../../lib/agent/qr";
import { shareOut } from "../../lib/agent/share-out";
import { firstName } from "../../lib/messages/thread";
import { useAgentStore } from "../../state/agent";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/** The code's side, about; a whole number of points a square, so no seams show. */
const SIDE = 216;

export default function AgentCodeScreen() {
	const insets = useSafeAreaInsets();
	const agent = useAgentStore((s) => s.agent);
	const code = useMemo(
		() => (agent ? qrRuns(agentLink(agent.slug)) : null),
		[agent],
	);
	if (!agent || !code) return <View style={styles.screen} />;
	const dot = Math.floor(SIDE / code.size);
	return (
		<View style={styles.screen}>
			<PageBar onBack={() => router.back()} title="" collapsed />
			<View style={styles.body}>
				<Face name={agent.name} photoUrl={agent.photoUrl} size={72} />
				<Text style={styles.name}>{agent.name}</Text>
				{agent.brokerage ? (
					<Text style={styles.sub}>{agent.brokerage}</Text>
				) : null}
				<View
					style={styles.card}
					accessible
					accessibilityRole="image"
					accessibilityLabel={`The code to connect with ${agent.name}`}
				>
					<View style={{ width: dot * code.size, height: dot * code.size }}>
						{code.runs.map((r) => (
							<View
								key={`${r.row}:${r.from}`}
								style={[
									styles.run,
									{
										top: r.row * dot,
										left: r.from * dot,
										width: r.length * dot,
										height: dot,
									},
								]}
							/>
						))}
					</View>
				</View>
				<Text style={styles.line}>
					Point a phone’s camera here to connect with {firstName(agent.name)} on
					Percho.
				</Text>
			</View>
			<View style={[ui.foot, { paddingBottom: insets.bottom + 12 }]}>
				<Pressable
					style={ui.cta}
					onPress={() => void shareOut(agentLink(agent.slug))}
					accessibilityRole="button"
				>
					<Text style={ui.ctaTxt}>Share my link</Text>
				</Pressable>
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	body: { flex: 1, alignItems: "center", paddingTop: 16 },
	name: { ...textStyles.title1, color: colors.ink, marginTop: 12 },
	sub: { ...textStyles.footnote, color: colors.ink2, marginTop: 2 },
	card: {
		marginTop: 24,
		padding: 18,
		borderRadius: radii.tile + 6,
		borderWidth: 1,
		borderColor: colors.border,
		// A camera wants it on white, whatever the page is.
		backgroundColor: "#FFFFFF",
	},
	run: { position: "absolute", backgroundColor: colors.accent },
	line: {
		...textStyles.body,
		fontSize: 15,
		lineHeight: 21,
		color: colors.ink2,
		textAlign: "center",
		marginTop: 20,
		marginHorizontal: 56,
	},
});
