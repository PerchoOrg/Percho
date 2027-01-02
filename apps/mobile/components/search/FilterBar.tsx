/**
 * The top of Search and of the agent's Community Picks (phase1653; drawn on
 * `/demos/search-live-v2`, owner 2027-01-01: 「这版基本上可以了」, then 「做」):
 * the box a place is chosen in, one Filters button for everything else, and a
 * row of green tags for what is set, each with its ×. Nothing set, no row.
 *
 * It was a row of four buttons under the box, Where · Price · Home type · More
 * (phase1095), each its own sheet: 「UI 上你这几个 filtering condition where price
 * … more 这几个啊，总觉得有一点奇怪」. A place is now in the box alone, as
 * Zillow and Redfin have it.
 *
 * `FilterBar` stands over the list or the map; `PlaceField` takes its place
 * while the box is in use (`PlacePage` is under it). The agent's page of
 * communities and homes has both (phase1668, phase1678), its box asking for an
 * address too.
 */
import { whereLabel } from "@percho/shared/finder";
import { type ReactNode, useState } from "react";
import {
	ActivityIndicator,
	Pressable,
	ScrollView,
	StyleSheet,
	View,
} from "react-native";
import type { Among, Asked } from "../../lib/search/among";
import { type FilterSection, filterTags } from "../../lib/search/filter-tags";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { TAB_BAR_FONT, TAB_BAR_GLYPH } from "../TabBarIconFont";
import { Text, TextInput } from "../Text";
import { androidLift } from "../android-edge";
import { FiltersSheet } from "./FiltersSheet";

const PLACEHOLDER = "City, community, school";

const Glyph = ({ of }: { of: "search" | "you" }) => (
	<Text allowFontScaling={false} style={styles.glyph}>
		{TAB_BAR_GLYPH[of]}
	</Text>
);

export function FilterBar({
	among,
	filters,
	onChange,
	onPlace,
	onDone,
	placeholder = PLACEHOLDER,
	under,
	lifted = false,
}: {
	among: Among;
	filters: Asked;
	onChange: (patch: Partial<Asked>) => void;
	/** The box tapped. */
	onPlace: () => void;
	/** The sheet was put away, or a tag or the place taken off. */
	onDone?: () => void;
	/** What the empty box says. */
	placeholder?: string;
	/** Between the box and the tags, which come and go. */
	under?: ReactNode;
	/** Over the map: each part is a white one of its own. */
	lifted?: boolean;
}) {
	/** The sheet, and where in it to begin. */
	const [open, setOpen] = useState<{ at: FilterSection | null } | null>(null);
	const tags = filterTags(filters);
	const placed = filters.where.length > 0;
	const ground = lifted ? styles.lifted : styles.flat;
	const takeOff = (patch: Partial<Asked>) => {
		onChange(patch);
		onDone?.();
	};
	return (
		<View>
			<View style={styles.line}>
				<View style={[styles.box, ground]}>
					<Pressable
						style={styles.boxPress}
						onPress={onPlace}
						accessibilityRole="search"
					>
						<Glyph of="search" />
						<Text
							style={[styles.words, placed && styles.placed]}
							numberOfLines={1}
						>
							{placed
								? [...new Set(filters.where.map(whereLabel))].join(", ")
								: placeholder}
						</Text>
					</Pressable>
					{placed && (
						<Pressable
							style={styles.clear}
							onPress={() => takeOff({ where: [] })}
							accessibilityRole="button"
							accessibilityLabel="Clear the place"
						>
							<Text style={styles.clearTxt}>✕</Text>
						</Pressable>
					)}
				</View>
				<Pressable
					style={({ pressed }) => [
						styles.button,
						ground,
						pressed && styles.pressed,
					]}
					onPress={() => setOpen({ at: null })}
					accessibilityRole="button"
				>
					<Glyph of="you" />
					<Text style={styles.buttonTxt}>
						{tags.length > 0 ? `Filters · ${tags.length}` : "Filters"}
					</Text>
				</Pressable>
			</View>
			{under}
			{tags.length > 0 && (
				<ScrollView
					horizontal
					showsHorizontalScrollIndicator={false}
					contentContainerStyle={styles.tags}
					keyboardShouldPersistTaps="handled"
				>
					{tags.map((t) => (
						<View key={t.words} style={[styles.tag, lifted && styles.lift]}>
							<Pressable
								style={styles.tagWords}
								onPress={() => setOpen({ at: t.section })}
								accessibilityRole="button"
							>
								<Text style={styles.tagTxt}>{t.words}</Text>
							</Pressable>
							<Pressable
								style={styles.tagOff}
								onPress={() => takeOff(t.off)}
								accessibilityRole="button"
								accessibilityLabel={`Remove ${t.words}`}
							>
								<Text style={styles.tagX}>✕</Text>
							</Pressable>
						</View>
					))}
				</ScrollView>
			)}
			<FiltersSheet
				open={open}
				among={among}
				filters={filters}
				onChange={onChange}
				onClose={() => {
					setOpen(null);
					onDone?.();
				}}
			/>
		</View>
	);
}

/** The box in use: a word typed names a place, and "‹" puts it away. */
export function PlaceField({
	typed,
	onType,
	onBack,
	onSubmit,
	onFocus,
	onBlur,
	busy = false,
	placeholder = PLACEHOLDER,
	lifted = false,
	autoFocus = true,
}: {
	typed: string;
	onType: (typed: string) => void;
	onBack: () => void;
	/** The keyboard's Search, with the words as they stood when it was pressed;
	 *  without it the key only puts the keyboard away. */
	onSubmit?: (typed: string) => void;
	onFocus?: () => void;
	onBlur?: () => void;
	busy?: boolean;
	placeholder?: string;
	lifted?: boolean;
	/** False on the way back to what was typed: the keyboard would be over it. */
	autoFocus?: boolean;
}) {
	return (
		<View style={styles.line}>
			{/* Not collapsable: with the shadow the box takes its children in as its
			    own views, and a text box that is moved loses the keyboard. It went
			    at the second figure of an address (phase1652). */}
			<View
				collapsable={false}
				style={[styles.box, lifted ? styles.lifted : styles.flat]}
			>
				<Pressable
					style={styles.back}
					onPress={onBack}
					hitSlop={8}
					accessibilityRole="button"
					accessibilityLabel="Back"
				>
					<Text style={styles.backTxt}>‹</Text>
				</Pressable>
				<TextInput
					style={styles.input}
					value={typed}
					onChangeText={onType}
					placeholder={placeholder}
					placeholderTextColor={colors.ink3}
					autoFocus={autoFocus}
					autoCorrect={false}
					autoCapitalize="words"
					returnKeyType={onSubmit ? "search" : "done"}
					onSubmitEditing={(e) => onSubmit?.(e.nativeEvent.text)}
					onFocus={onFocus}
					onBlur={onBlur}
				/>
				{busy && <ActivityIndicator size="small" color={colors.ink2} />}
				{typed.length > 0 && (
					<Pressable
						style={styles.clear}
						onPress={() => onType("")}
						accessibilityRole="button"
						accessibilityLabel="Clear search"
					>
						<Text style={styles.clearTxt}>✕</Text>
					</Pressable>
				)}
			</View>
		</View>
	);
}

const H = 46;

const styles = StyleSheet.create({
	line: { flexDirection: "row", gap: 8, paddingHorizontal: 16 },
	flat: { backgroundColor: colors.surface2 },
	lift: {
		shadowColor: "#000",
		shadowOpacity: 0.14,
		shadowRadius: 6,
		shadowOffset: { width: 0, height: 2 },
		elevation: 3,
	},
	lifted: {
		backgroundColor: colors.surface,
		shadowColor: "#000",
		shadowOpacity: 0.14,
		shadowRadius: 8,
		shadowOffset: { width: 0, height: 2 },
		...androidLift(4),
	},
	box: {
		flex: 1,
		minWidth: 0,
		height: H,
		borderRadius: H / 2,
		flexDirection: "row",
		alignItems: "center",
	},
	boxPress: {
		flex: 1,
		minWidth: 0,
		height: H,
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		paddingLeft: 14,
		paddingRight: 8,
	},
	glyph: { fontFamily: TAB_BAR_FONT, fontSize: 18, color: colors.ink },
	words: {
		...textStyles.body,
		fontSize: 16,
		flex: 1,
		minWidth: 0,
		color: colors.ink3,
	},
	placed: { color: colors.ink, fontWeight: "600" },
	clear: {
		width: 40,
		height: H,
		alignItems: "center",
		justifyContent: "center",
	},
	clearTxt: { fontSize: 15, fontWeight: "600", color: colors.ink2 },
	button: {
		height: H,
		borderRadius: H / 2,
		paddingHorizontal: 15,
		flexDirection: "row",
		alignItems: "center",
		gap: 7,
	},
	pressed: { opacity: 0.6 },
	buttonTxt: { ...textStyles.headline, fontSize: 16, color: colors.ink },
	back: {
		width: 42,
		height: H,
		paddingLeft: 6,
		alignItems: "center",
		justifyContent: "center",
	},
	backTxt: { fontSize: 32, lineHeight: 36, color: colors.ink },
	input: { ...textStyles.body, flex: 1, height: H, color: colors.ink },

	tags: { gap: 7, paddingHorizontal: 16, paddingTop: 9, paddingBottom: 3 },
	tag: {
		flexDirection: "row",
		height: 36,
		borderRadius: 18,
		backgroundColor: colors.accent,
	},
	tagWords: { justifyContent: "center", paddingLeft: 14, paddingRight: 4 },
	tagTxt: { ...textStyles.footnote, fontWeight: "600", color: colors.surface },
	tagOff: { width: 32, alignItems: "center", justifyContent: "center" },
	tagX: { fontSize: 12, fontWeight: "700", color: colors.surface },
});
