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
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { logoFor } from "../../lib/community/explore";
import { openLink } from "../../lib/open-link";
import { colors, fonts } from "../../theme/tokens";

const ACROSS = 4;

function Logo({ url, label }: { url: string; label: string }) {
	const logo = logoFor(url);
	const [failed, setFailed] = useState(false);
	if (!logo || failed) {
		return (
			<View style={[styles.logo, styles.initial]}>
				<Text style={styles.initialText}>
					{label.trim().charAt(0).toUpperCase()}
				</Text>
			</View>
		);
	}
	return (
		<View style={styles.logo}>
			<Image
				source={{ uri: logo }}
				style={styles.logoImage}
				onError={() => setFailed(true)}
			/>
		</View>
	);
}

export function ResourceGrid({
	groups,
	touch,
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
}) {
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
