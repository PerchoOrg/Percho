/**
 * Saved with no account (phase1643): what was liked on the agents' lists this
 * phone opened, each list's under its agent's name, and the way to keep them.
 * A heart here is the list's own Like: off, the agent's list has it off too. As
 * on the tab itself, its tile stays until the tab is left.
 */
import { ScrollView, StyleSheet, View } from "react-native";
import { openPlace } from "../../lib/place/open-card";
import type { SavedTile } from "../../lib/saved/shelves";
import { answerPick } from "../../lib/you/agent-picks";
import { useFinderStore } from "../../state/finder";
import {
	type PhonePick,
	type PhonePlace,
	firstName,
	usePhonePicks,
} from "../../state/phone-picks";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";
import { OnThisPhone } from "../picks/KeepList";
import { SavedGrid } from "./SavedViews";

const NONE: ReadonlySet<string> = new Set();

/** "Suwanee, GA" under a community; under Suwanee itself, its state alone. */
const whereOf = (p: PhonePlace) =>
	p.kind === "city" ? p.place.replace(`${p.name}, `, "") : p.place;

const tileOf = (p: PhonePlace): SavedTile => ({
	id: p.id,
	kind: p.kind === "city" ? "area" : "community",
	lines: { name: p.name, where: whereOf(p), figures: [] },
	...(p.cover ? { thumbUrl: p.cover } : {}),
	href: `/${p.kind}/${p.slug}`,
});

export function PhoneSaves({
	lists,
	off,
	onOff,
	signedIn,
}: {
	/** Those with something to show. */
	lists: readonly PhonePick[];
	/** The places whose heart came off on this visit. */
	off: ReadonlySet<string>;
	onOff: (placeId: string) => void;
	/** The account is taking them over: nothing more to ask. */
	signedIn: boolean;
}) {
	const size = useFinderStore((s) => s.tiles);
	const like = usePhonePicks((s) => s.like);
	const press = async (code: string, place: PhonePlace) => {
		const on = !place.liked;
		if (!on) onOff(place.id);
		like(code, place.id, on);
		const status = await answerPick(code, "react", {
			communityId: place.id,
			verdict: on ? "like" : null,
		});
		if (status !== 200) like(code, place.id, !on);
	};
	return (
		<ScrollView contentContainerStyle={s.body}>
			{lists.map((l) => {
				const shown = l.places.filter((p) => p.liked || off.has(p.id));
				const tiles = shown.map(tileOf);
				return (
					<View key={l.code}>
						<Text
							style={s.from}
						>{`From ${firstName(l.agent.name)}’s list`}</Text>
						<SavedGrid
							tiles={tiles}
							size={size}
							selecting={false}
							picked={[]}
							unsaved={new Set(shown.filter((p) => !p.liked).map((p) => p.id))}
							unpickable={NONE}
							onPress={(t) => {
								if (t.href)
									void openPlace(
										tiles.flatMap((x) => x.href ?? []),
										t.href,
										"saved",
									);
							}}
							onHeart={(t) => {
								const place = l.places.find((p) => p.id === t.id);
								if (place) void press(l.code, place);
							}}
						/>
					</View>
				);
			})}
			{signedIn ? null : (
				<View style={s.strip}>
					<OnThisPhone lists={lists} />
				</View>
			)}
		</ScrollView>
	);
}

const s = StyleSheet.create({
	body: { paddingBottom: 24, gap: 20 },
	from: {
		...textStyles.footnote,
		color: colors.ink2,
		paddingHorizontal: 20,
		marginBottom: 8,
	},
	strip: {
		marginHorizontal: 20,
		borderRadius: radii.tile,
		overflow: "hidden",
	},
});
