/**
 * `/welcome` — "agent or buyer?", on the first open of the app (phase876;
 * after sign-in only, phase506–874). The rule is in `lib/agent/role-ask.ts`,
 * the push in `components/RoleGate.tsx`.
 *
 * Two cards, each saying what that side gets (owner 2026-12-10: 「在选择页面
 * 要写清楚作为agent / buyer 分别的benefit 是什么 可以干什么」), and no way
 * round them. Both go on to sign-up: the agent's cannot be skipped, the
 * buyer's has "Not now". The agent's third line is not built yet — he asked
 * for it on the card anyway, without a "soon" mark (「不要soon」).
 *
 * The two cards share the whole screen, in larger type (phase879, owner:
 * 「两个选项应该占据全屏 字也可以跟着大一点」). Words as he set them: "video
 * tour", not Spotlight, which needs explaining — 「就用video tour 大家都懂的」
 * — and "community", never "neighborhood".
 */
import { Stack, router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type RoleStage, roleRoute } from "../lib/agent/role-ask";
import { useAgentStore } from "../state/agent";
import { useAuthStore } from "../state/auth";
import { useRoleAsk } from "../state/role-ask";
import { colors, radii } from "../theme/tokens";
import { textStyles } from "../theme/typography";

const BUYER = [
	"Watch a short tour of each community before you visit",
	"Schools, drive times, prices and safety, side by side",
	"Save the places you like and see the homes for sale there",
];

const AGENT = [
	"Your photos become a community video tour with your name and voice",
	"Share the link. Buyers reach you from your card",
	"Community picks with active listings to send your clients",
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

	const answer = (stage: RoleStage) => {
		setStage(stage);
		const agent = useAgentStore.getState();
		const next = roleRoute({
			stage,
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
				paddingTop: insets.top + 24,
				paddingBottom: insets.bottom + 24,
				paddingHorizontal: 20,
			}}
		>
			<Stack.Screen options={{ gestureEnabled: false }} />
			<Text style={styles.title}>Welcome to Percho</Text>
			<Text style={styles.sub}>Which one are you?</Text>

			<Choice
				title="I’m buying a home"
				points={BUYER}
				cta="Continue as a buyer"
				onPress={() => answer("buyer")}
			/>
			<Choice
				title="I’m a real estate agent"
				points={AGENT}
				cta="Continue as an agent"
				onPress={() => answer("agent")}
			/>
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	title: { ...textStyles.title1, color: colors.ink },
	sub: {
		...textStyles.body,
		color: colors.ink2,
		marginTop: 4,
		marginBottom: 14,
	},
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
		color: colors.accent,
		marginBottom: 4,
	},
	point: { flexDirection: "row", alignItems: "flex-start", marginTop: 8 },
	dot: {
		width: 6,
		height: 6,
		borderRadius: 3,
		backgroundColor: colors.accent,
		marginTop: 9,
		marginRight: 12,
	},
	pointTxt: { ...textStyles.body, color: colors.ink, flex: 1 },
	cta: {
		backgroundColor: colors.cta,
		borderRadius: radii.btn,
		minHeight: 48,
		alignItems: "center",
		justifyContent: "center",
		marginTop: 14,
	},
	ctaTxt: { ...textStyles.headline, color: colors.onCard },
});
