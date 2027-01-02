/**
 * One community into a conversation by itself, from its ＋ (phase1673; owner,
 * 2027-01-01: 「还是应该可以支持单独的 community 分享，不用成一个 pix … 你看看怎么能把这个
 * 分开，然后同时支持」).
 *
 * Several are a list of Community Picks, with a name, a note and a page the
 * client answers on; one needs none of that, and goes as its own card, which
 * opens its page. The two are a row each in the ＋, never one chooser that ends
 * in either (he took that back in phase1176). Chosen from what Send picks'
 * second step chooses from, and as it does (`StepCommunities`): a tap opens one,
 * its circle ticks it, and another ticked takes its place.
 *
 * It goes as a home does (`client-homes.tsx`): into the conversation to a
 * client with the app or another agent (`agentId` in place of `id`); to a
 * client with no account by the share sheet, as the link to its film with the
 * agent's card under it, and into the conversation once that has gone.
 */
import { type FinderFilters, NO_FILTERS } from "@percho/shared/finder";
import { greetingName } from "@percho/shared/picks";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Alert, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { InLanguage } from "../../components/Text";
import type { KeptMap } from "../../components/agent/picks/PicksMap";
import { Foot, ui } from "../../components/agent/picks/flow-ui";
import { StepCommunities } from "../../components/agent/picks/steps";
import { PageBar } from "../../components/page-bar/PageBar";
import { usePickPlaces } from "../../hooks/use-pick-places";
import { type PickTile, sendToClient } from "../../lib/agent/api";
import { lookAtPlace } from "../../lib/agent/look";
import { communityText } from "../../lib/agent/picks";
import { shareOut } from "../../lib/agent/share-out";
import { ONE_COMMUNITY } from "../../lib/agent/words";
import { coverWideUrl } from "../../lib/api/base";
import { sendMessage } from "../../lib/messages/api";
import { shareUrl } from "../../lib/share/share-link";
import { makeUuid } from "../../lib/uuid";
import { useAgentStore } from "../../state/agent";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

export default function ClientCommunityScreen() {
	const { id, agentId, name, inApp } = useLocalSearchParams<{
		/** The client's key; absent in a conversation with an agent. */
		id?: string;
		/** The agent written to, in a conversation that is not with a client. */
		agentId?: string;
		name: string;
		/** "1" when the client has the app; an agent written to always has. */
		inApp?: string;
	}>();
	const insets = useSafeAreaInsets();
	const viaLink = agentId === undefined && inApp !== "1";
	const mySlug = useAgentStore((s) => s.agent?.slug);
	const [filters, setFilters] = useState<FinderFilters>(NO_FILTERS);
	const [face, setFace] = useState<"list" | "map">("list");
	const keptMap = useRef<KeptMap | null>(null);
	// A city's film is not a card a message carries.
	const from = usePickPlaces({ cities: false });
	const [picked, setPicked] = useState<PickTile | null>(null);
	const [busy, setBusy] = useState(false);
	/** The share sheet closed without saying the link went. */
	const [unsure, setUnsure] = useState(false);
	/** A community's message keeps its id: sent again after a failure, it is the same one. */
	const messageIds = useRef(new Map<string, string>());

	const toggle = (placeId: string) => {
		setUnsure(false);
		setPicked((now) =>
			now?.id === placeId ? null : (from.tiles?.get(placeId) ?? now),
		);
	};

	/** Into the conversation. `quiet`: the agent has passed the link on themselves. */
	const record = async (place: PickTile, quiet: boolean) => {
		setBusy(true);
		const messageId = messageIds.current.get(place.id) ?? makeUuid();
		messageIds.current.set(place.id, messageId);
		const sent = { id: messageId, body: "", communityId: place.id };
		const r = agentId
			? await sendMessage({ ...sent, agentId })
			: await sendToClient(id ?? "", { ...sent, ...(quiet ? { quiet } : {}) });
		if (r.ok) return router.back();
		setBusy(false);
		Alert.alert("Couldn’t send it", "Please try again.");
	};

	const send = async (place: PickTile) => {
		if (!viaLink) return record(place, false);
		const url = shareUrl({ kind: "community", ...place }, mySlug);
		// Recorded only once the link has gone: a sheet closed sends nothing.
		if (
			await shareOut(communityText(greetingName(name ?? ""), place.name, url))
		)
			return record(place, true);
		setUnsure(true);
	};

	return (
		// The box, Filters and the page of places are the buyer's too: an agent's
		// screens are English.
		<InLanguage lang="en">
			<View style={styles.screen}>
				<PageBar
					onBack={() => (face === "map" ? setFace("list") : router.back())}
					title={ONE_COMMUNITY}
					collapsed
				/>
				<StepCommunities
					one
					from={from}
					filters={filters}
					onFilters={(patch) => setFilters((now) => ({ ...now, ...patch }))}
					ticked={picked ? [picked.id] : []}
					chosen={picked ? [picked] : []}
					face={face}
					onFace={setFace}
					keptMap={keptMap}
					onToggle={toggle}
				/>
				<Foot
					label={viaLink ? "Share the link" : "Send in the app"}
					onPress={() => picked && void send(picked)}
					disabled={!picked}
					busy={busy}
					bottom={insets.bottom}
					{...(picked
						? {
								tray: (
									<Picked
										place={picked}
										onOpen={() =>
											lookAtPlace(picked, {
												on: true,
												toggle: () => toggle(picked.id),
											})
										}
									/>
								),
							}
						: {})}
					{...(viaLink && unsure && picked && !busy
						? {
								extra: (
									<Pressable
										style={styles.markSent}
										onPress={() => void record(picked, true)}
										hitSlop={8}
										accessibilityRole="button"
									>
										<Text style={styles.markSentTxt}>
											Sent it already? Mark as sent
										</Text>
									</Pressable>
								),
							}
						: {})}
				/>
			</View>
		</InLanguage>
	);
}

/** What goes, over the button: the ticked photograph may be far down the list. It opens the place, as the covers of several do. */
function Picked({ place, onOpen }: { place: PickTile; onOpen: () => void }) {
	return (
		<Pressable
			style={({ pressed }) => [ui.tray, pressed && ui.pressed]}
			onPress={onOpen}
			accessibilityRole="button"
			accessibilityLabel={`See ${place.name}`}
		>
			<Image
				resizeMethod="resize"
				source={{ uri: coverWideUrl(place.cover) }}
				style={ui.trayCover}
			/>
			<Text style={styles.name} numberOfLines={1}>
				{place.name}
			</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	name: { ...textStyles.headline, flex: 1, fontSize: 15, color: colors.ink },
	markSent: { alignSelf: "center" },
	markSentTxt: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.accent,
	},
});
