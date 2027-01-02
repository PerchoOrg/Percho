/**
 * The bar over a conversation (phase1137): back, whose it is, and their phone
 * when they gave one. Their name opens their own page (phase1662), which has
 * what the "…" at the right held until then.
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
import { Arrow } from "./PersonPage";

export function ThreadBar({
	name,
	sub,
	photoUrl,
	phone,
	onBack,
	onPerson,
}: {
	name: string;
	/** "Keller Williams" */
	sub?: string | null;
	photoUrl: string | null;
	phone?: string | null;
	onBack: () => void;
	/** Absent until the conversation is read. */
	onPerson?: () => void;
}) {
	const insets = useSafeAreaInsets();
	return (
		<View style={[styles.wrap, { paddingTop: insets.top + PAGE_BAR_TOP_GAP }]}>
			<View style={styles.row}>
				<BackDisc onPress={onBack} />
				<Pressable
					style={({ pressed }) => [styles.who, pressed && styles.down]}
					onPress={onPerson}
					disabled={!onPerson}
					accessibilityRole="button"
				>
					<Face name={name} photoUrl={photoUrl} size={34} />
					<View style={styles.text}>
						<View style={styles.line}>
							<Text style={styles.name} numberOfLines={1}>
								{name}
							</Text>
							{onPerson ? (
								<View style={styles.arrow}>
									<Arrow />
								</View>
							) : null}
						</View>
						{sub ? (
							<Text style={styles.sub} numberOfLines={1}>
								{sub}
							</Text>
						) : null}
					</View>
				</Pressable>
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
	line: { flexDirection: "row", alignItems: "center", gap: 6 },
	/** Taller than the name: the line stays the name's height. */
	arrow: { marginVertical: -4 },
	name: { ...textStyles.headline, color: colors.ink, flexShrink: 1 },
	sub: { ...textStyles.note, color: colors.ink2 },
	act: {
		width: 32,
		height: 32,
		alignItems: "center",
		justifyContent: "center",
	},
	down: { opacity: 0.6 },
});
