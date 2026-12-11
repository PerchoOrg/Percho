/**
 * A sent list as its client sees it, drawn in the app (phase904; owner:
 * 「换一个preview button 在这个页面里 并且有没有可能同时做一个in app
 * preview?」): the letter and each community with the agent's note, from the
 * list as it stands. At the foot: the page itself in the browser, and Share.
 */
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
	ActivityIndicator,
	Pressable,
	ScrollView,
	Share,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ui } from "../../../components/agent/picks/flow-ui";
import { ClientPage } from "../../../components/agent/picks/steps";
import { PageBar, PageTitle } from "../../../components/page-bar/PageBar";
import {
	COLLAPSE_SCROLL_THROTTLE,
	usePageCollapse,
} from "../../../hooks/use-page-collapse";
import { type PickDetail, getPick } from "../../../lib/agent/api";
import { sendText } from "../../../lib/agent/picks";
import { openLink } from "../../../lib/open-link";
import { useAgentStore } from "../../../state/agent";
import { colors } from "../../../theme/tokens";

export default function PickPreviewScreen() {
	const insets = useSafeAreaInsets();
	const { id } = useLocalSearchParams<{ id: string }>();
	const agent = useAgentStore((s) => s.agent);
	const [pick, setPick] = useState<PickDetail | null>(null);
	const [failed, setFailed] = useState(false);
	const { collapsed, onScroll, onTitleLayout } = usePageCollapse();
	const title = pick ? `What ${pick.clientName} sees` : "Preview";

	useEffect(() => {
		if (!id) return;
		void getPick(id).then((r) => {
			if (r.ok) setPick(r.data.pick);
			else setFailed(true);
		});
	}, [id]);

	return (
		<View style={styles.screen}>
			<PageBar
				onBack={() => router.back()}
				title={title}
				collapsed={collapsed}
			/>
			{!pick ? (
				<View style={styles.center}>
					{failed ? (
						<Text style={ui.rowSub}>Couldn’t open this list.</Text>
					) : (
						<ActivityIndicator color={colors.ink3} />
					)}
				</View>
			) : (
				<>
					<ScrollView
						contentContainerStyle={ui.body}
						onScroll={onScroll}
						scrollEventThrottle={COLLAPSE_SCROLL_THROTTLE}
					>
						<PageTitle flush onLayout={onTitleLayout}>
							{title}
						</PageTitle>
						<View style={styles.gap} />
						<ClientPage
							agent={agent}
							letter={{ title: pick.title, note: pick.note ?? "" }}
							places={pick.places}
							reasons={pick.reasons ?? {}}
						/>
					</ScrollView>
					<View
						style={[
							ui.foot,
							styles.pair,
							{ paddingBottom: insets.bottom + 12 },
						]}
					>
						<Pressable
							style={[ui.ghost, styles.half]}
							onPress={() => void openLink(pick.url)}
							accessibilityRole="button"
						>
							<Text style={ui.ghostTxt}>Open in browser</Text>
						</Pressable>
						<Pressable
							style={[ui.cta, styles.half]}
							onPress={() =>
								void Share.share({ message: sendText(pick.title, pick.url) })
							}
							accessibilityRole="button"
						>
							<Text style={ui.ctaTxt}>Share link</Text>
						</Pressable>
					</View>
				</>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	center: { flex: 1, alignItems: "center", justifyContent: "center" },
	/** Under the large title, before the letter. */
	gap: { height: 12 },
	pair: { flexDirection: "row", gap: 10 },
	half: { flex: 1 },
});
