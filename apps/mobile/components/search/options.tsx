/**
 * The answers Filters are made of (phase1653; drawn on `/demos/search-live-v2`):
 * one of a few, as a line cut into parts with "Any" at its left, or any of
 * several, as pills. An option is its words, no counts printed, and one that
 * would leave nothing is greyed and cannot be chosen; chosen, it fills green.
 */
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text, useTx } from "../Text";

export interface Option {
	key: string;
	label: string;
	on: boolean;
	/** It would leave nothing. */
	none?: boolean;
	onPress: () => void;
}

/** One answer of a few. `any` takes it back; left out where one is always chosen. */
export function Segments({
	options,
	any,
}: {
	options: readonly Option[];
	any?: { on: boolean; onPress: () => void; label?: string };
}) {
	const anyLabel = any?.label ?? "Any";
	// "Cualquiera" needs more than one part's share of the line.
	const long = useTx()(anyLabel).length > 6 && any?.label === undefined;
	return (
		<View style={styles.line}>
			{any && (
				<Pressable
					style={[styles.part, long && styles.long, any.on && styles.any]}
					onPress={any.onPress}
					accessibilityRole="button"
					accessibilityState={{ selected: any.on }}
				>
					<Text
						style={styles.txt}
						numberOfLines={1}
						adjustsFontSizeToFit
						minimumFontScale={0.8}
					>
						{anyLabel}
					</Text>
				</Pressable>
			)}
			{options.map((o) => {
				const none = o.none === true && !o.on;
				return (
					<Pressable
						key={o.key}
						style={[styles.part, o.on && styles.on]}
						onPress={o.onPress}
						disabled={none}
						accessibilityRole="button"
						accessibilityState={{ selected: o.on, disabled: none }}
					>
						<Text
							style={[styles.txt, o.on && styles.onTxt, none && styles.noneTxt]}
							numberOfLines={1}
							adjustsFontSizeToFit
							minimumFontScale={0.8}
						>
							{o.label}
						</Text>
					</Pressable>
				);
			})}
		</View>
	);
}

/** Pills, as many to a row as fit. */
export function Pills({ children }: { children: ReactNode }) {
	return <View style={styles.pills}>{children}</View>;
}

export function Pill({
	label,
	on,
	none = false,
	onPress,
}: Omit<Option, "key">) {
	const off = none && !on;
	return (
		<Pressable
			style={[styles.pill, on && styles.pillOn]}
			onPress={onPress}
			disabled={off}
			accessibilityRole="button"
			accessibilityState={{ selected: on, disabled: off }}
		>
			<Text style={[styles.txt, on && styles.onTxt, off && styles.noneTxt]}>
				{label}
			</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	line: {
		flexDirection: "row",
		height: 44,
		borderRadius: 12,
		padding: 3,
		backgroundColor: colors.surface2,
	},
	part: {
		flex: 1,
		borderRadius: 9,
		paddingHorizontal: 2,
		alignItems: "center",
		justifyContent: "center",
	},
	long: { flex: 1.5 },
	on: { backgroundColor: colors.accent },
	any: {
		backgroundColor: colors.surface,
		shadowColor: "#000",
		shadowOpacity: 0.14,
		shadowRadius: 2,
		shadowOffset: { width: 0, height: 1 },
		elevation: 1,
	},
	pills: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
	pill: {
		height: 40,
		borderRadius: 20,
		borderWidth: 1,
		borderColor: colors.border,
		paddingHorizontal: 15,
		justifyContent: "center",
	},
	pillOn: { backgroundColor: colors.accent, borderColor: colors.accent },
	txt: { ...textStyles.footnote, color: colors.ink },
	onTxt: { color: colors.surface, fontWeight: "600" },
	noneTxt: { color: colors.seriesMuted },
});
