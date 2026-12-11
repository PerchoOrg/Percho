/**
 * A list to choose from with a search box over it (phase902) — Send picks'
 * City and Community dropdowns. Owner: 「find new city 和commujity应该是drop
 * down with search insgead of 显示全部 以后要多的多 … 三个数字放一行」: each
 * option is its name, a line under it (where it is, its three figures on one
 * line) and, for a community, its cover. Several can be chosen; choosing
 * applies at once and Done closes.
 */
import { useState } from "react";
import {
	FlatList,
	Image,
	Pressable,
	StyleSheet,
	Text,
	TextInput,
	View,
} from "react-native";
import { colors, radii } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";
import { BottomSheet } from "../../BottomSheet";
import { Tick } from "./flow-ui";

export type PickerItem = {
	key: string;
	label: string;
	/** Under the name: where it is and its figures. */
	line?: string;
	cover?: string;
	/** Cannot be chosen now (the list is full). */
	blocked?: boolean;
};

export function PickerSheet({
	visible,
	title,
	placeholder,
	items,
	selected,
	onToggle,
	onClose,
}: {
	visible: boolean;
	title: string;
	placeholder: string;
	items: readonly PickerItem[];
	selected: readonly string[];
	onToggle: (key: string) => void;
	onClose: () => void;
}) {
	const [query, setQuery] = useState("");
	const q = query.trim().toLowerCase();
	const shown = q
		? items.filter(
				(i) =>
					i.label.toLowerCase().includes(q) ||
					i.line?.toLowerCase().includes(q),
			)
		: items;
	return (
		<BottomSheet visible={visible} detent="large" onClose={onClose}>
			<View style={styles.fill}>
				<View style={styles.head}>
					<Text style={styles.title}>{title}</Text>
					<Pressable onPress={onClose} hitSlop={10} accessibilityRole="button">
						<Text style={styles.done}>Done</Text>
					</Pressable>
				</View>
				<View style={styles.search}>
					<Text style={styles.searchIcon}>⌕</Text>
					<TextInput
						style={styles.searchInput}
						value={query}
						onChangeText={setQuery}
						placeholder={placeholder}
						placeholderTextColor={colors.ink3}
						autoCorrect={false}
						clearButtonMode="while-editing"
					/>
				</View>
				<FlatList
					data={shown}
					keyExtractor={(i) => i.key}
					keyboardShouldPersistTaps="handled"
					contentContainerStyle={styles.list}
					ListEmptyComponent={
						<Text style={styles.none}>Nothing by that name yet.</Text>
					}
					renderItem={({ item, index }) => {
						const on = selected.includes(item.key);
						const blocked = !on && item.blocked === true;
						return (
							<Pressable
								style={[
									styles.row,
									index === 0 && styles.first,
									blocked && styles.blocked,
								]}
								onPress={() => onToggle(item.key)}
								disabled={blocked}
								accessibilityRole="checkbox"
								accessibilityState={{ checked: on, disabled: blocked }}
							>
								<Tick on={on} blocked={blocked} />
								{item.cover ? (
									<Image source={{ uri: item.cover }} style={styles.cover} />
								) : null}
								<View style={styles.text}>
									<Text style={styles.label} numberOfLines={1}>
										{item.label}
									</Text>
									{item.line ? (
										<Text
											style={styles.line}
											numberOfLines={1}
											adjustsFontSizeToFit
											minimumFontScale={0.7}
										>
											{item.line}
										</Text>
									) : null}
								</View>
							</Pressable>
						);
					}}
				/>
			</View>
		</BottomSheet>
	);
}

const styles = StyleSheet.create({
	fill: { flex: 1 },
	head: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		paddingHorizontal: 20,
		paddingTop: 4,
		paddingBottom: 10,
	},
	title: { ...textStyles.title2, fontSize: 20, color: colors.ink },
	done: { ...textStyles.headline, color: colors.accent },
	search: {
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		backgroundColor: colors.surface2,
		borderRadius: radii.btn,
		paddingHorizontal: 14,
		height: 44,
		marginHorizontal: 20,
	},
	searchIcon: { fontSize: 17, color: colors.ink3 },
	searchInput: {
		...textStyles.body,
		color: colors.ink,
		flex: 1,
		paddingVertical: 0,
	},
	list: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 40 },
	none: { ...textStyles.footnote, color: colors.ink2, marginTop: 16 },
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 10,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	first: { borderTopWidth: 0 },
	blocked: { opacity: 0.45 },
	cover: {
		width: 44,
		height: 44,
		borderRadius: 9,
		backgroundColor: colors.surface2,
	},
	text: { flex: 1, minWidth: 0 },
	label: { ...textStyles.headline, color: colors.ink },
	line: { ...textStyles.footnote, color: colors.ink2 },
});
