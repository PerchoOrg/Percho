/**
 * Community Picks (phase1148; owner 2026-12-22: 「哪里manage 所有的community
 * picks? 要不说community picks /my spotlights 并且右上角有个加号（子页面也要
 * 加号）」, `/demos/messages-tab-v3` screen 3) — every list the agent made, a
 * card each, new homes waiting first, with the filter by state over them
 * (phase902). The ＋ starts a new one; a draft left on the way is the first
 * card (phase904).
 *
 * Until then this page was the Agent tab's "N more": the clients, and their
 * lists once a state was chosen. The clients are all on the tab now.
 */
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DraftRow } from "../../../components/agent/DraftRow";
import { PickRow } from "../../../components/agent/PickRow";
import {
	type ListFilter,
	PicksFilter,
} from "../../../components/agent/PicksFilter";
import { PLUS_PAGE, PlusButton } from "../../../components/agent/PlusButton";
import { PageBar, PageTitle } from "../../../components/page-bar/PageBar";
import {
	COLLAPSE_SCROLL_THROTTLE,
	usePageCollapse,
} from "../../../hooks/use-page-collapse";
import { picksIn, picksInOrder } from "../../../lib/agent/picks";
import { PICKS } from "../../../lib/agent/words";
import { useAgentStore } from "../../../state/agent";
import { useAuthStore } from "../../../state/auth";
import { draftInProgress, usePicksDraft } from "../../../state/picks-draft";
import { colors } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";

export default function CommunityPicksScreen() {
	const insets = useSafeAreaInsets();
	const { collapsed, onScroll, onTitleLayout } = usePageCollapse();
	const userId = useAuthStore((s) => s.session?.user.id ?? null);
	const picks = useAgentStore((s) => s.picks);
	const loadPicks = useAgentStore((s) => s.loadPicks);
	const draft = usePicksDraft((s) => s.draft);
	const resetDraft = usePicksDraft((s) => s.reset);
	const [filter, setFilter] = useState<ListFilter>("all");
	const ordered = picksInOrder(picks);
	const hasDraft = draftInProgress(draft, userId);
	useFocusEffect(
		useCallback(() => {
			void loadPicks();
		}, [loadPicks]),
	);
	return (
		<View style={styles.screen}>
			<PageBar
				onBack={() => router.back()}
				title={PICKS.one}
				collapsed={collapsed}
				right={
					<PlusButton
						size={PLUS_PAGE}
						onPress={() => router.push("/agent/picks/new")}
						accessibilityLabel={PICKS.create}
					/>
				}
			/>
			<ScrollView
				contentContainerStyle={[
					styles.body,
					{ paddingBottom: insets.bottom + 24 },
				]}
				onScroll={onScroll}
				scrollEventThrottle={COLLAPSE_SCROLL_THROTTLE}
			>
				<PageTitle flush onLayout={onTitleLayout}>
					{PICKS.one}
				</PageTitle>
				<View style={styles.gap} />
				<PicksFilter picks={ordered} value={filter} onChange={setFilter} />
				{hasDraft && userId && filter === "all" ? (
					<DraftRow draft={draft} onDiscard={() => resetDraft(userId)} />
				) : null}
				{/* Each list is its own card (phase900). */}
				{picksIn(ordered, filter).map((p) => (
					<PickRow key={p.id} pick={p} />
				))}
				{ordered.length === 0 && !hasDraft ? (
					<Text style={styles.empty}>
						Pick communities for a client and send them one link. You’ll see
						which ones they like.
					</Text>
				) : null}
			</ScrollView>
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	body: { paddingHorizontal: 20 },
	/** Under the large title, before the filter. */
	gap: { height: 14 },
	empty: { ...textStyles.footnote, color: colors.ink2 },
});
