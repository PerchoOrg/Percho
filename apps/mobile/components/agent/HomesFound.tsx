/**
 * The homes an agent may send that pass, in a list or on a map, each opened by
 * a tap and ticked by the circle beside it: the other half of the page of
 * communities and homes (`app/agent/client-places.tsx`), as `CommunitiesFound`
 * is the first. The homes of the communities the client put a heart on come
 * first, then the rest.
 *
 * Every home is said as the listing has it, with its brokerage and FMLS number
 * beside it and FMLS's terms under the list.
 */
import type { ClientHome } from "@percho/shared/messages";
import type { RefObject } from "react";
import {
	ActivityIndicator,
	Image,
	Pressable,
	SectionList,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { FmlsDisclosure } from "../FmlsDisclosure";
import { homeWords } from "../messages/HomeCard";
import { VIEW_SWITCH_HEIGHT, ViewSwitch } from "../search/ViewSwitch";
import { HomesMap } from "./HomesMap";
import { StatusTag } from "./StatusTag";
import type { KeptMap } from "./picks/PicksMap";
import { TickButton } from "./picks/flow-ui";

export function HomesFound({
	passing,
	who,
	asked,
	narrowed,
	failed,
	retry,
	ticked,
	full,
	face,
	onFace,
	keptMap,
	onOpen,
	onToggle,
}: {
	/** Null while that is not known. */
	passing: { liked: ClientHome[]; more: ClientHome[] } | null;
	/** The client, by the name they are greeted with. */
	who: string;
	/** What was asked for: the map moves when this changes. */
	asked: string;
	/** Something is asked. */
	narrowed: boolean;
	failed: boolean;
	retry: () => void;
	/** By id, communities among them. */
	ticked: readonly string[];
	/** As many are ticked as can be. */
	full: boolean;
	face: "list" | "map";
	onFace: (face: "list" | "map") => void;
	/** Where the map was, for coming back to it. */
	keptMap: RefObject<KeptMap | null>;
	onOpen: (home: ClientHome) => void;
	onToggle: (home: ClientHome) => void;
}) {
	if (passing === null)
		return failed ? (
			<View style={styles.missed}>
				<Text style={styles.none}>The homes for sale didn’t load.</Text>
				<Pressable onPress={retry} hitSlop={12} accessibilityRole="button">
					<Text style={styles.retry}>Try again</Text>
				</Pressable>
			</View>
		) : (
			<View style={styles.fill}>
				<ActivityIndicator style={styles.wait} color={colors.ink3} />
			</View>
		);
	const { liked, more } = passing;
	if (face === "map")
		return (
			<HomesMap
				homes={[...liked, ...more]}
				fitKey={asked}
				ticked={ticked}
				full={full}
				kept={keptMap}
				onOpen={onOpen}
				onToggle={onToggle}
				onList={() => onFace("list")}
			/>
		);
	const sections = [
		{ title: `Where ${who} liked`, data: liked },
		{ title: liked.length > 0 ? "More for sale" : "For sale", data: more },
	].filter((g) => g.data.length > 0);
	return (
		<View style={styles.fill}>
			<SectionList
				sections={sections}
				keyExtractor={(h) => h.id}
				stickySectionHeadersEnabled={false}
				contentContainerStyle={styles.body}
				initialNumToRender={10}
				renderSectionHeader={({ section }) => (
					<Text style={styles.head}>
						{`${section.title} · ${section.data.length.toLocaleString("en-US")}`}
					</Text>
				)}
				renderItem={({ item }) => {
					const on = ticked.includes(item.id);
					return (
						<HomeRow
							home={item}
							on={on}
							off={full && !on}
							onOpen={() => onOpen(item)}
							onTick={() => onToggle(item)}
						/>
					);
				}}
				ListEmptyComponent={
					<Text style={styles.none}>
						{narrowed
							? "No home for sale fits all of it. Take one off above."
							: "No homes for sale now."}
					</Text>
				}
				ListFooterComponent={
					sections.length > 0 ? (
						<FmlsDisclosure variant="results" style={styles.fmls} />
					) : null
				}
			/>
			{sections.length > 0 ? (
				<ViewSwitch to="map" bottom={16} onPress={() => onFace("map")} />
			) : null}
		</View>
	);
}

export function HomeRow({
	home,
	on,
	off,
	onOpen,
	onTick,
}: {
	home: ClientHome;
	on: boolean;
	/** As many are ticked as can be sent, and this is not one of them. */
	off: boolean;
	onOpen: () => void;
	onTick: () => void;
}) {
	const w = homeWords(home);
	return (
		<View style={styles.row}>
			<Pressable
				style={({ pressed }) => [styles.home, pressed && styles.down]}
				onPress={onOpen}
				accessibilityRole="button"
			>
				{home.photo ? (
					<Image
						resizeMethod="resize"
						source={{ uri: home.photo }}
						style={styles.photo}
					/>
				) : (
					<View style={styles.photo} />
				)}
				<View style={styles.text}>
					<View style={styles.priceLine}>
						{w.price ? <Text style={styles.price}>{w.price}</Text> : null}
						<StatusTag status={home.status} />
					</View>
					{w.figures ? <Text style={styles.line}>{w.figures}</Text> : null}
					{w.where ? (
						<Text style={styles.line} numberOfLines={1}>
							{w.where}
						</Text>
					) : null}
					{w.courtesy ? (
						<Text style={styles.courtesy}>
							{/* The number stays beside its "FMLS". */}
							{w.courtesy.replace("FMLS #", "FMLS\u00a0#")}
						</Text>
					) : null}
				</View>
			</Pressable>
			<TickButton
				on={on}
				blocked={off}
				label={home.address ?? "the home"}
				onPress={onTick}
			/>
		</View>
	);
}

const styles = StyleSheet.create({
	fill: { flex: 1 },
	body: { paddingHorizontal: 20, paddingBottom: VIEW_SWITCH_HEIGHT + 40 },
	wait: { marginTop: 22 },
	none: {
		...textStyles.footnote,
		color: colors.ink2,
		textAlign: "center",
		marginTop: 22,
	},
	missed: { flex: 1, alignItems: "center", gap: 10 },
	retry: { ...textStyles.headline, fontSize: 15, color: colors.accent },
	head: {
		...textStyles.footnote,
		color: colors.ink3,
		marginTop: 14,
		marginBottom: 2,
	},
	row: {
		flexDirection: "row",
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
	},
	home: {
		flex: 1,
		minWidth: 0,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 10,
	},
	down: { opacity: 0.7 },
	photo: {
		width: 76,
		height: 60,
		borderRadius: 10,
		backgroundColor: colors.surface2,
	},
	text: { flex: 1, minWidth: 0 },
	priceLine: { flexDirection: "row", alignItems: "center", gap: 8 },
	price: { ...textStyles.headline, color: colors.ink },
	line: { ...textStyles.footnote, color: colors.ink2, marginTop: 1 },
	courtesy: {
		...textStyles.note,
		fontSize: 11,
		color: colors.ink3,
		marginTop: 3,
	},
	fmls: { paddingTop: 16 },
});
