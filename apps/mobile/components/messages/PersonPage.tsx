/**
 * The person behind a conversation, opened by their name over it (phase1662;
 * owner, 2027-01-01, of a "…" there that held "Same person as…", Report and
 * Block: 「从来没见过在和人对话的时候有这个」, then 「a」 on
 * `/demos/chat-menus-v1`). What is of use comes first; Report and Block are at
 * the foot, as the phone's own Messages has them. They may move and not go:
 * the App Store asks both of an app people write to each other in.
 *
 * The agent's page of a client is `app/agent/clients/about/[id].tsx`, the
 * buyer's of an agent `app/messages/about/[id].tsx`.
 */
import type { ReactNode } from "react";
import {
	Text as NativeText,
	Pressable,
	ScrollView,
	StyleSheet,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { MenuItem } from "../../lib/messages/menu";
import { colors, fonts, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Face } from "../Face";
import { Text } from "../Text";
import { PageBar } from "../page-bar/PageBar";

export function PersonPage({
	name,
	photoUrl,
	line,
	onBack,
	safety,
	children,
}: {
	name: string;
	photoUrl: string | null;
	/** "Keller Williams" */
	line: string | null;
	onBack: () => void;
	/** Report and Block (`safetyItems`); none for a client with no account. */
	safety: readonly MenuItem[];
	children?: ReactNode;
}) {
	const insets = useSafeAreaInsets();
	return (
		<View style={styles.screen}>
			<PageBar onBack={onBack} />
			<ScrollView
				contentContainerStyle={[
					styles.body,
					{ paddingBottom: insets.bottom + 16 },
				]}
			>
				<View style={styles.who}>
					<Face name={name} photoUrl={photoUrl} size={76} />
					<NativeText style={styles.name} numberOfLines={2}>
						{name}
					</NativeText>
					{line ? <NativeText style={styles.line}>{line}</NativeText> : null}
				</View>
				{children}
				<View style={styles.fill} />
				<PersonRows items={safety} quiet />
			</ScrollView>
		</View>
	);
}

export type PersonRow = MenuItem & {
	/** At the right: "770-555-0100". */
	value?: string;
	/** It leads on to something: an arrow at the right. */
	on?: boolean;
};

/** A card of rows, one thing to do in each. */
export function PersonRows({
	items,
	quiet = false,
}: {
	items: readonly PersonRow[];
	quiet?: boolean;
}) {
	if (items.length === 0) return null;
	return (
		<View style={personStyles.card}>
			{items.map((item, i) => (
				<Pressable
					key={item.label}
					style={({ pressed }) => [
						styles.row,
						i > 0 && personStyles.rule,
						pressed && styles.down,
					]}
					onPress={item.go}
					accessibilityRole="button"
				>
					<Text
						style={[
							styles.label,
							!item.value && styles.fill,
							quiet && styles.quiet,
							item.destructive && styles.danger,
						]}
					>
						{item.label}
					</Text>
					{item.value ? (
						<NativeText style={styles.value} numberOfLines={1}>
							{item.value}
						</NativeText>
					) : null}
					{item.on ? <Arrow /> : null}
				</Pressable>
			))}
		</View>
	);
}

/** "›": what it stands by opens a page. */
export function Arrow() {
	return <NativeText style={styles.arrow}>›</NativeText>;
}

/** The cards of the page, for what an agent's has of its own. */
export const personStyles = StyleSheet.create({
	card: {
		borderRadius: radii.tile,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		backgroundColor: colors.surface,
		marginBottom: 22,
	},
	rule: {
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
});

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	body: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 6 },
	who: { alignItems: "center", marginBottom: 22 },
	name: {
		...textStyles.title2,
		color: colors.ink,
		textAlign: "center",
		marginTop: 10,
	},
	line: {
		...textStyles.footnote,
		color: colors.ink2,
		textAlign: "center",
		marginTop: 2,
	},
	/** Report and Block stand at the foot of a short page. */
	fill: { flex: 1 },
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		minHeight: 52,
		paddingHorizontal: 14,
	},
	label: { ...textStyles.body, color: colors.ink },
	quiet: { color: colors.ink2 },
	danger: { color: colors.neg },
	value: {
		...textStyles.footnote,
		color: colors.ink2,
		flex: 1,
		textAlign: "right",
	},
	arrow: {
		fontFamily: fonts.ui,
		fontSize: 24,
		lineHeight: 26,
		color: colors.ink3,
	},
	down: { opacity: 0.6 },
});
