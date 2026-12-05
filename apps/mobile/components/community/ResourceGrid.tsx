/**
 * A place's Resources as a grid of site icons, four across, the name under
 * each (phase686; owner's pick "2" off `/demos/nearby-ending-v4`, after
 * 「加的resource tab里有点乱 要显示每个链接的logo」). The Explore page's Resources
 * and the third tab of the page after a film are this one grid.
 *
 * A site with no icon — the read failed, or the link is not https — wears its
 * label's initial on the green.
 */
import { useState } from "react";
import {
	Image,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { logoFor } from "../../lib/community/explore";
import { openLink } from "../../lib/open-link";
import { colors, fonts } from "../../theme/tokens";

const ACROSS = 4;

function Logo({
	url,
	label,
	small = false,
}: { url: string; label: string; small?: boolean }) {
	const logo = logoFor(url);
	const [failed, setFailed] = useState(false);
	if (!logo || failed) {
		return (
			<View style={[styles.logo, styles.initial, small && styles.logoSmall]}>
				<Text style={[styles.initialText, small && styles.initialTextSmall]}>
					{label.trim().charAt(0).toUpperCase()}
				</Text>
			</View>
		);
	}
	return (
		<View style={[styles.logo, small && styles.logoSmall]}>
			<Image
				source={{ uri: logo }}
				style={small ? styles.logoImageSmall : styles.logoImage}
				onError={() => setFailed(true)}
			/>
		</View>
	);
}

export function ResourceGrid({
	groups,
	touch,
	rows,
}: {
	groups: readonly {
		group: string;
		links: readonly { label: string; url: string }[];
	}[];
	/**
	 * On a deck card a `Pressable` does not fire (the deck owns the tap): the
	 * card passes its own touch-start handler per link, and the feed opens it.
	 * Absent, a tile opens its link itself.
	 */
	touch?: (url: string) => () => void;
	/**
	 * One line a group, its name at the left and its links — a small icon and
	 * the word beside it (phase696: 「图标再小一点 make this section very
	 * concise」) — scrolling sideways to the screen's edge `bleed` away — the Explore page's Tools (phase691;
	 * owner: 「dont make tools too long, just one category one line, and you
	 * can swipe to see more」). The tab on the page after a film keeps the grid.
	 */
	rows?: { bleed: number };
}) {
	if (rows) {
		return (
			<View style={styles.lines}>
				{groups.map((g) => (
					<View key={g.group} style={styles.line}>
						<Text style={styles.lineLabel} numberOfLines={1}>
							{g.group}
						</Text>
						<ScrollView
							horizontal
							showsHorizontalScrollIndicator={false}
							style={{ marginRight: -rows.bleed }}
							contentContainerStyle={{ paddingRight: rows.bleed }}
						>
							{g.links.map((l) => (
								<Pressable
									key={l.url}
									style={({ pressed }) => [
										styles.lineTile,
										pressed && styles.pressed,
									]}
									onPress={() => void openLink(l.url)}
									accessibilityRole="link"
								>
									<Logo url={l.url} label={l.label} small />
									<Text style={styles.lineText} numberOfLines={1}>
										{l.label}
									</Text>
								</Pressable>
							))}
						</ScrollView>
					</View>
				))}
			</View>
		);
	}
	return (
		<View>
			{groups.map((g) => (
				<View key={g.group} style={styles.group}>
					<Text style={styles.groupLabel}>{g.group}</Text>
					<View style={styles.tiles}>
						{g.links.map((l) =>
							touch ? (
								<View
									key={l.url}
									style={styles.tile}
									onTouchStart={touch(l.url)}
									accessibilityRole="link"
									accessibilityLabel={l.label}
								>
									<Logo url={l.url} label={l.label} />
									<Text style={styles.label} numberOfLines={2}>
										{l.label}
									</Text>
								</View>
							) : (
								<Pressable
									key={l.url}
									style={({ pressed }) => [
										styles.tile,
										pressed && styles.pressed,
									]}
									onPress={() => void openLink(l.url)}
									accessibilityRole="link"
								>
									<Logo url={l.url} label={l.label} />
									<Text style={styles.label} numberOfLines={2}>
										{l.label}
									</Text>
								</Pressable>
							),
						)}
					</View>
				</View>
			))}
		</View>
	);
}

const styles = StyleSheet.create({
	lines: { gap: 10 },
	line: { flexDirection: "row", alignItems: "center" },
	lineLabel: {
		width: 78,
		fontFamily: fonts.ui,
		fontSize: 13,
		color: colors.ink2,
	},
	lineTile: {
		flexDirection: "row",
		alignItems: "center",
		gap: 5,
		marginRight: 14,
	},
	lineText: {
		fontFamily: fonts.ui,
		fontSize: 14,
		fontWeight: "500",
		color: colors.ink,
	},
	logoSmall: { width: 22, height: 22, borderRadius: 6 },
	logoImageSmall: { width: 16, height: 16, borderRadius: 3 },
	initialTextSmall: { fontSize: 12 },
	group: { marginBottom: 14 },
	groupLabel: {
		fontFamily: fonts.ui,
		fontSize: 12,
		fontWeight: "600",
		color: colors.ink2,
		letterSpacing: 0.6,
		textTransform: "uppercase",
		marginBottom: 8,
	},
	tiles: { flexDirection: "row", flexWrap: "wrap", rowGap: 12 },
	tile: { width: `${100 / ACROSS}%`, alignItems: "center", gap: 5 },
	pressed: { opacity: 0.6 },
	logo: {
		width: 48,
		height: 48,
		borderRadius: 13,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: colors.bg,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
	},
	logoImage: { width: 32, height: 32, borderRadius: 6 },
	initial: { backgroundColor: colors.accent, borderWidth: 0 },
	initialText: {
		fontFamily: fonts.ui,
		fontSize: 21,
		fontWeight: "700",
		color: colors.bg,
	},
	label: {
		fontFamily: fonts.ui,
		fontSize: 12,
		lineHeight: 15,
		fontWeight: "500",
		color: colors.ink,
		textAlign: "center",
		paddingHorizontal: 2,
	},
});
