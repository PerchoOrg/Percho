/**
 * An agent's card (phase670 as "Account") — opened from their photo at the
 * top right of the You tab, and since phase1161 nothing but the card.
 *
 * The page IS the card (phase935; owner 2026-12-10: 「如果是agent 直接显示
 * agent card的内容不要再加一层」): the photo and the fields
 * (`components/agent/AgentCardForm.tsx`), saving themselves as they are typed
 * (phase940; owner: 「不要有save button 默认自动保存」).
 *
 * Until phase1161 a "Settings" group stood under it — Personal Voice, Change
 * password, "I'm an agent", Sign out — with Delete account below, and the
 * page was the Account of an account with no card too. Owner, 2026-12-23:
 * 「点击头像后还有一个setting … 这里的setting和you tab里的有啥不一样？能
 * 合并吗」. All of it is on `/settings` now, which the You tab opens for
 * anyone; an account with no card has no picture there and no way here.
 *
 * An agent's screen, so English in every language, as theirs are.
 */
import { router } from "expo-router";
import { useEffect } from "react";
import {
	KeyboardAvoidingView,
	Platform,
	ScrollView,
	StyleSheet,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { InLanguage } from "../components/Text";
import { AgentCardForm } from "../components/agent/AgentCardForm";
import { PageBar, PageTitle } from "../components/page-bar/PageBar";
import {
	COLLAPSE_SCROLL_THROTTLE,
	usePageCollapse,
} from "../hooks/use-page-collapse";
import { useAgentStore } from "../state/agent";
import { useAuthStore } from "../state/auth";
import { colors } from "../theme/tokens";

export default function Account() {
	const insets = useSafeAreaInsets();
	const { collapsed, onScroll, onTitleLayout } = usePageCollapse();
	const session = useAuthStore((s) => s.session);
	const agentFor = useAgentStore((s) => s.userId);
	const agent = useAgentStore((s) => s.agent);
	const card = session && agentFor === session.user.id ? agent : null;

	// Signed out, or no card: there is nothing of this page to show.
	useEffect(() => {
		if (!card && router.canGoBack()) router.back();
	}, [card]);
	if (!card) return null;

	return (
		<InLanguage lang="en">
			<KeyboardAvoidingView
				style={styles.screen}
				behavior={Platform.OS === "ios" ? "padding" : undefined}
			>
				<PageBar
					onBack={() => router.back()}
					title="Agent card"
					collapsed={collapsed}
				/>
				<ScrollView
					contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
					keyboardShouldPersistTaps="handled"
					onScroll={onScroll}
					scrollEventThrottle={COLLAPSE_SCROLL_THROTTLE}
				>
					<PageTitle onLayout={onTitleLayout}>Agent card</PageTitle>
					<View style={styles.body}>
						<AgentCardForm />
					</View>
				</ScrollView>
			</KeyboardAvoidingView>
		</InLanguage>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	body: { paddingHorizontal: 20 },
});
