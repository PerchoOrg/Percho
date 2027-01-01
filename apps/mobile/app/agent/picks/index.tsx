/**
 * Community Picks (phase1148; owner 2026-12-22: 「哪里manage 所有的community
 * picks? 要不说community picks /my spotlights 并且右上角有个加号（子页面也要
 * 加号）」, `/demos/messages-tab-v3` screen 3) — every list the agent made, a
 * card each, new homes waiting first, with the filter by state over them
 * (phase902). The ＋ starts a new one; a draft left on the way is the first
 * card (phase904).
 *
 * A card pulled left shows what its page has behind "…": Close link — Reopen,
 * for a closed one — and Delete (phase1170; owner: 「Community picks 页面也应该
 * 支持滑动操作」). A list not shared yet has no link to close.
 *
 * Until then this page was the Agent tab's "N more": the clients, and their
 * lists once a state was chosen. The clients are all on the tab now.
 */
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DraftRow } from "../../../components/agent/DraftRow";
import { PickRow } from "../../../components/agent/PickRow";
import {
	type ListFilter,
	PicksFilter,
} from "../../../components/agent/PicksFilter";
import { PLUS_PAGE, PlusButton } from "../../../components/agent/PlusButton";
import {
	type SwipeAction,
	closeSwiped,
} from "../../../components/messages/SwipeRow";
import { PageBar, PageTitle } from "../../../components/page-bar/PageBar";
import {
	COLLAPSE_SCROLL_THROTTLE,
	usePageCollapse,
} from "../../../hooks/use-page-collapse";
import {
	type PickListItem,
	deletePick,
	updatePick,
} from "../../../lib/agent/api";
import { ownLists } from "../../../lib/agent/people";
import { askToClose, askToDelete } from "../../../lib/agent/pick-ask";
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
	// Picks begun and left for others (phase1172): each its own card.
	const kept = usePicksDraft((s) => s.kept).filter((k) =>
		draftInProgress(k, userId),
	);
	const resumeDraft = usePicksDraft((s) => s.resume);
	const dropDraft = usePicksDraft((s) => s.drop);
	const [filter, setFilter] = useState<ListFilter>("all");
	const ordered = picksInOrder(ownLists(picks));
	const hasDraft = draftInProgress(draft, userId);
	// A list made at Create picks and not sent is its draft's own (phase1181):
	// the draft's card stands for both, and goes on from where it stopped —
	// under Draft as under All.
	const draftsShown = filter === "all" || filter === "draft";
	const inDrafts = new Set(
		[...(hasDraft ? [draft] : []), ...kept].flatMap((k) =>
			Object.values(k.lists),
		),
	);
	useFocusEffect(
		useCallback(() => {
			void loadPicks();
		}, [loadPicks]),
	);

	const setClosed = async (p: PickListItem, closed: boolean) => {
		const r = await updatePick(p.id, { closed });
		if (r.ok) return void loadPicks();
		Alert.alert(
			closed ? "Couldn’t close it" : "Couldn’t reopen it",
			"Please try again.",
		);
	};
	const remove = async (p: PickListItem) => {
		const r = await deletePick(p.id);
		if (r.ok) return void loadPicks();
		Alert.alert("Couldn’t delete it", "Please try again.");
	};
	const actionsOf = (p: PickListItem): SwipeAction[] => [
		...(p.closed
			? [
					{
						label: "Reopen",
						tone: "accent" as const,
						onPress: () => void setClosed(p, false),
					},
				]
			: p.draft
				? []
				: [
						{
							label: "Close link",
							tone: "ink" as const,
							onPress: () => askToClose(p, () => void setClosed(p, true)),
						},
					]),
		{
			label: "Delete",
			tone: "danger",
			onPress: () => askToDelete(() => void remove(p)),
		},
	];

	return (
		<View style={styles.screen} onTouchStart={closeSwiped}>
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
				{hasDraft && userId && draftsShown ? (
					<DraftRow draft={draft} onDiscard={() => resetDraft(userId)} />
				) : null}
				{userId && draftsShown
					? kept.map((k) => (
							<DraftRow
								key={k.id}
								draft={k}
								onOpen={() => resumeDraft(userId, k.id)}
								onDiscard={() => dropDraft(k.id)}
							/>
						))
					: null}
				{/* Each list is its own card (phase900). */}
				{picksIn(ordered, filter)
					.filter((p) => !(p.draft && inDrafts.has(p.id)))
					.map((p) => (
						<PickRow key={p.id} pick={p} actions={actionsOf(p)} />
					))}
				{ordered.length === 0 && !hasDraft && kept.length === 0 ? (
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
