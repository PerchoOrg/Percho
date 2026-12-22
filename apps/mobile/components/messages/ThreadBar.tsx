/**
 * The bar over a conversation (phase1136): back, whose it is, their phone when
 * they gave one, and "…".
 */
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { callAgent } from "../../lib/agent/contact";
import { PAGE_BAR_ROW, PAGE_BAR_TOP_GAP } from "../../lib/page-bar";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Face } from "../Face";
import { RedlineIcon } from "../cards/redline/RedlineChrome";
import { BackDisc } from "../page-bar/PageBar";

export function ThreadBar({
	name,
	sub,
	photoUrl,
	phone,
	onBack,
	onMore,
}: {
	name: string;
	/** "Keller Williams" */
	sub?: string | null;
	photoUrl: string | null;
	phone?: string | null;
	onBack: () => void;
	/** Absent until there is something to do. */
	onMore?: () => void;
}) {
	const insets = useSafeAreaInsets();
	return (
		<View style={[styles.wrap, { paddingTop: insets.top + PAGE_BAR_TOP_GAP }]}>
			<View style={styles.row}>
				<BackDisc onPress={onBack} />
				<View style={styles.who}>
					<Face name={name} photoUrl={photoUrl} size={34} />
					<View style={styles.text}>
						<Text style={styles.name} numberOfLines={1}>
							{name}
						</Text>
						{sub ? (
							<Text style={styles.sub} numberOfLines={1}>
								{sub}
							</Text>
						) : null}
					</View>
				</View>
				{phone ? (
					<Pressable
						onPress={() => callAgent(phone)}
						hitSlop={8}
						style={styles.act}
						accessibilityRole="button"
						accessibilityLabel={`Call ${name}`}
					>
						<RedlineIcon name="phone" size={22} color={colors.accent} />
					</Pressable>
				) : null}
				{onMore ? (
					<Pressable
						onPress={onMore}
						hitSlop={8}
						style={styles.act}
						accessibilityRole="button"
						accessibilityLabel="More"
					>
						{[0, 1, 2].map((i) => (
							<View key={i} style={styles.dot} />
						))}
					</Pressable>
				) : null}
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	wrap: {
		backgroundColor: colors.bg,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
		paddingBottom: 6,
	},
	row: {
		height: PAGE_BAR_ROW,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingHorizontal: 16,
	},
	who: {
		flex: 1,
		minWidth: 0,
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
	},
	text: { flex: 1, minWidth: 0 },
	name: { ...textStyles.headline, color: colors.ink },
	sub: { ...textStyles.note, color: colors.ink2 },
	act: {
		width: 32,
		height: 32,
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		gap: 4,
	},
	dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.ink },
});
