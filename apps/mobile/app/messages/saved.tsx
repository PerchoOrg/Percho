/**
 * A buyer sends their agent a place from Saved (phase1172;
 * `/demos/client-chat-v2`, item 6): the ＋ of a conversation opens this list
 * of the communities and homes they saved, and the one tapped goes into the
 * conversation as its card.
 */
import { fmlsNumberLabel } from "@percho/shared/fmls";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
	ActivityIndicator,
	Alert,
	ScrollView,
	StyleSheet,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FmlsDisclosure } from "../../components/FmlsDisclosure";
import { PlaceRow } from "../../components/PlaceRow";
import { Text, useTx } from "../../components/Text";
import { PageBar } from "../../components/page-bar/PageBar";
import { sendMessage } from "../../lib/messages/api";
import { KIND_WORD } from "../../lib/place/lines";
import { makeUuid } from "../../lib/uuid";
import { useSavedStore } from "../../state/saved";
import { useSavedRowsStore } from "../../state/saved-rows";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

export default function SavedToSendScreen() {
	const { agentId } = useLocalSearchParams<{ agentId: string }>();
	const insets = useSafeAreaInsets();
	const say = useTx();
	const items = useSavedStore((s) => s.items);
	const rows = useSavedRowsStore((s) => s.rows);
	const [sending, setSending] = useState<string | null>(null);

	// A community or a home that Saved has drawn; a saved city has no card to send.
	const places = items.flatMap((item) => {
		const row = rows[item.id];
		return item.kind !== "area" && row?.status === "ready" && row.lines
			? [{ ...item, kind: item.kind, row, lines: row.lines }]
			: [];
	});

	const send = async (id: string, kind: "listing" | "community") => {
		if (sending) return;
		setSending(id);
		const r = await sendMessage({
			id: makeUuid(),
			agentId,
			body: "",
			...(kind === "listing" ? { listingId: id } : { communityId: id }),
		});
		setSending(null);
		if (r.ok) return router.back();
		Alert.alert(say("Something went wrong. Please try again."));
	};

	return (
		<View style={styles.screen}>
			<PageBar onBack={() => router.back()} title="Saved" collapsed />
			<ScrollView
				contentContainerStyle={[
					styles.body,
					{ paddingBottom: insets.bottom + 24 },
				]}
			>
				{places.length === 0 ? (
					<Text style={styles.none}>Nothing saved yet</Text>
				) : (
					places.map((p, i) => (
						<PlaceRow
							key={p.id}
							lines={p.lines}
							kindWord={KIND_WORD[p.kind]}
							rule={i > 0}
							dim={sending !== null && sending !== p.id}
							onPress={() => void send(p.id, p.kind)}
							{...(p.row.thumbUrl ? { imageUrl: p.row.thumbUrl } : {})}
							{...(p.row.mlsNumber
								? { foot: fmlsNumberLabel(p.row.mlsNumber) ?? "" }
								: {})}
							{...(sending === p.id
								? { right: <ActivityIndicator color={colors.ink3} /> }
								: {})}
						/>
					))
				)}
				{places.some((p) => p.row.mlsNumber) ? (
					<FmlsDisclosure variant="results" style={styles.fmls} />
				) : null}
			</ScrollView>
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	body: { paddingHorizontal: 20, paddingTop: 4 },
	fmls: { paddingTop: 16 },
	none: {
		...textStyles.footnote,
		color: colors.ink2,
		textAlign: "center",
		marginTop: 40,
	},
});
