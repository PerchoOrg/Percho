/**
 * `/agent/join` — "I'm an agent" (phase426). One screen that turns the
 * signed-in account into an agent: the card buyers see under the agent's
 * Spotlights. Reached from the Account page's "I'm an agent" (phase672). An
 * agent edits the card on the Account page itself since phase935; the form
 * is `components/agent/AgentCardForm.tsx`.
 *
 * Step 2 of 2 after "I'm a real estate agent" (phase876, `?first=1`): the
 * gate (`components/RoleGate.tsx`) brings it back until the card is saved —
 * or until its × takes the tap back (phase1614; owner 2026-12-31, of someone
 * who tapped it by mistake: 「增加一个退出口」), as Back does on the account's
 * page. No swipe: it would leave the step owed. No subtitle there (phase884,
 * owner: 「不要小标题解释」).
 */
import { Stack, router, useLocalSearchParams } from "expo-router";
import {
	KeyboardAvoidingView,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AgentCardForm } from "../../components/agent/AgentCardForm";
import { PageBar } from "../../components/page-bar/PageBar";
import {
	COLLAPSE_SCROLL_THROTTLE,
	usePageCollapse,
} from "../../hooks/use-page-collapse";
import type { AgentCard } from "../../lib/agent/api";
import { SPOTLIGHT } from "../../lib/agent/words";
import { useBackKey } from "../../lib/back-key";
import { useAgentStore } from "../../state/agent";
import { useRoleAsk } from "../../state/role-ask";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

const TITLE = "Tell buyers who you are";

export default function JoinScreen() {
	const insets = useSafeAreaInsets();
	const { collapsed, onScroll, onTitleLayout } = usePageCollapse();
	const current = useAgentStore((s) => s.agent);
	const first = useLocalSearchParams<{ first?: string }>().first === "1";

	/** Not an agent after all: signed in as they are, nothing more is owed. */
	const leave = () => {
		useRoleAsk.getState().set("none");
		if (router.canGoBack()) router.back();
		else router.navigate("/(tabs)/feed");
	};
	useBackKey(first, leave);

	const saved = (before: AgentCard | null) => {
		// An edit goes back to where it came from. Signing up on the first open
		// lands where an agent's app opens from then on: Search, the map up
		// (phase1500). From the Account page it lands on the Agent tab (phase890;
		// the You tab until then), where "New picks" and "New spotlight" are —
		// making one is the agent's own tap, not
		// something sign-up opens (owner 2026-12-02: 「这个是单独的步骤和按钮，
		// 不要直接打开」; phase426–562 went on to `/agent/new`).
		if (before) {
			router.back();
			return;
		}
		if (router.canDismiss()) router.dismissAll();
		router.navigate(first ? "/(tabs)/search" : "/(tabs)/agent");
	};

	return (
		<KeyboardAvoidingView style={styles.screen} behavior="padding">
			{first ? (
				<>
					<Stack.Screen options={{ gestureEnabled: false }} />
					<PageBar
						onClose={leave}
						title={TITLE}
						collapsed={collapsed}
						right={<Text style={styles.step}>STEP 2 OF 2</Text>}
					/>
				</>
			) : (
				<PageBar
					onClose={() => router.back()}
					title={TITLE}
					collapsed={collapsed}
				/>
			)}
			<ScrollView
				contentContainerStyle={{
					paddingTop: 4,
					paddingBottom: insets.bottom + 24,
					paddingHorizontal: 24,
				}}
				keyboardShouldPersistTaps="handled"
				onScroll={onScroll}
				scrollEventThrottle={COLLAPSE_SCROLL_THROTTLE}
			>
				<AgentCardForm
					cta={current ? "Save" : first ? "Finish" : "Continue"}
					onSaved={saved}
					header={
						<>
							<Text
								style={styles.title}
								onLayout={onTitleLayout}
								accessibilityRole="header"
							>
								{TITLE}
							</Text>
							{first ? (
								<View style={styles.titleGap} />
							) : (
								<Text style={styles.sub}>
									This is the card under your {SPOTLIGHT.one.toLowerCase()}s.
									Buyers who contact you from it reach you directly.
								</Text>
							)}
						</>
					}
				/>
			</ScrollView>
		</KeyboardAvoidingView>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	step: { ...textStyles.caption, color: colors.ink3 },
	titleGap: { height: 22 },
	title: { ...textStyles.title1, color: colors.ink },
	sub: {
		...textStyles.body,
		color: colors.ink2,
		marginTop: 6,
		marginBottom: 22,
	},
});
