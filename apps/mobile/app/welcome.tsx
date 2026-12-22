/**
 * `/welcome` — "agent or buyer?", on the first open of the app (phase876;
 * after sign-in only, phase506–874). The rule is in `lib/agent/role-ask.ts`,
 * the push in `components/RoleGate.tsx`.
 *
 * Two cards, each saying what that side gets (owner 2026-12-10: 「在选择页面
 * 要写清楚作为agent / buyer 分别的benefit 是什么 可以干什么」), and no way
 * round them. The agent goes on to sign-up, which cannot be skipped. The
 * buyer goes straight to the feed (phase1083; owner 2026-12-20, on
 * `/demos/app-subtraction-v1`) — until then the buyer too got the sign-up
 * page, with a "Not now"; sign-in is now asked at the first heart. The
 * agent's third line is not built yet — he asked for it on the card anyway,
 * without a "soon" mark (「不要soon」).
 *
 * The two cards share the whole screen, in larger type (phase879, owner:
 * 「两个选项应该占据全屏 字也可以跟着大一点」). Words as he set them: "video
 * tour", not Spotlight, which needs explaining — 「就用video tour 大家都懂的」
 * — and "community", never "neighborhood". Each line is what that person
 * gets, not what they can do (phase884, owner: 「要让人看的是benefits 不是
 * actions」), with no subtitle (「不要小标题解释」); words from
 * `/demos/role-choice-v4`.
 *
 * Not "buying": 「不一定buy可能rent 可能旅居」 — the card is "I'm moving", and
 * both buttons just say Continue (phase887). Type a step larger again so the
 * cards are less empty on a big phone (「两个部分都有很多空白」): lines 19 on
 * 25, card titles 30 — on an iPhone 15 the pair just fits; a 13 mini
 * scrolls a little.
 */
import { Stack, router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "../components/Text";
import { roleRoute } from "../lib/agent/role-ask";
import { trackUsage } from "../lib/usage/track";
import { useAgentStore } from "../state/agent";
import { useAuthStore } from "../state/auth";
import { useRoleAsk } from "../state/role-ask";
import { colors, radii } from "../theme/tokens";
import { textStyles } from "../theme/typography";

const BUYER = [
	"Know a community before you ever visit",
	"Personalized community recommendations that fit your life",
	"Fewer weekends lost touring the wrong places",
];

const AGENT = [
	"Branded community video tours that make you the local expert",
	"Keep clients coming back with community picks and live listings",
	"More leads from every tour you share",
];

function Choice(props: {
	title: string;
	points: readonly string[];
	cta: string;
	onPress: () => void;
}) {
	return (
		<View style={styles.choice}>
			<View>
				<Text style={styles.choiceTitle}>{props.title}</Text>
				{props.points.map((p) => (
					<View key={p} style={styles.point}>
						<View style={styles.dot} />
						<Text style={styles.pointTxt}>{p}</Text>
					</View>
				))}
			</View>
			<Pressable
				style={styles.cta}
				onPress={props.onPress}
				accessibilityRole="button"
			>
				<Text style={styles.ctaTxt}>{props.cta}</Text>
			</Pressable>
		</View>
	);
}

export default function WelcomeScreen() {
	const insets = useSafeAreaInsets();
	const setStage = useRoleAsk((s) => s.set);

	const answer = (role: "buyer" | "agent") => {
		trackUsage({ type: "role_pick", role });
		// A buyer is owed nothing more: the feed is under this screen.
		if (role === "buyer") {
			setStage("done");
			router.back();
			return;
		}
		setStage("agent");
		const agent = useAgentStore.getState();
		const next = roleRoute({
			stage: "agent",
			legacy: [],
			userId: useAuthStore.getState().session?.user.id ?? null,
			agentFor: agent.userId,
			agentKnown: agent.known,
			isAgent: !!agent.agent,
		});
		// The step owed next takes this screen's place; with none (or the
		// server's answer still on its way) the gate takes it from where the
		// phone was.
		if (next && next !== "done") router.replace(next);
		else router.back();
	};

	return (
		<ScrollView
			style={styles.screen}
			contentContainerStyle={{
				flexGrow: 1,
				paddingTop: insets.top + 16,
				paddingBottom: insets.bottom + 12,
				paddingHorizontal: 20,
			}}
		>
			<Stack.Screen options={{ gestureEnabled: false }} />
			<Text style={styles.title}>Welcome to Percho</Text>

			<Choice
				title="I’m moving"
				points={BUYER}
				cta="Continue"
				onPress={() => answer("buyer")}
			/>
			<Choice
				title="I’m a real estate agent"
				points={AGENT}
				cta="Continue"
				onPress={() => answer("agent")}
			/>
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	title: { ...textStyles.title1, color: colors.ink, marginBottom: 16 },
	choice: {
		borderWidth: 1,
		borderColor: colors.border,
		borderRadius: radii.btn,
		paddingHorizontal: 16,
		paddingTop: 16,
		paddingBottom: 16,
		marginBottom: 12,
		// The two cards split the screen; the button keeps to the card's foot.
		flex: 1,
		justifyContent: "space-between",
	},
	choiceTitle: {
		...textStyles.title2,
		fontSize: 30,
		color: colors.accent,
		marginBottom: 4,
	},
	point: { flexDirection: "row", alignItems: "flex-start", marginTop: 12 },
	dot: {
		width: 7,
		height: 7,
		borderRadius: 4,
		backgroundColor: colors.accent,
		marginTop: 9,
		marginRight: 12,
	},
	pointTxt: {
		...textStyles.body,
		fontSize: 19,
		lineHeight: 25,
		color: colors.ink,
		flex: 1,
	},
	cta: {
		backgroundColor: colors.cta,
		borderRadius: radii.btn,
		minHeight: 52,
		alignItems: "center",
		justifyContent: "center",
		marginTop: 16,
	},
	ctaTxt: { ...textStyles.headline, color: colors.onCard },
});
