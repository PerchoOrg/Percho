/**
 * The places "From the places you liked" is read from, with a heart on each
 * (phase730; owner, 2026-12-06: 「from the places you liked 这一块能人工改吗？」,
 * shape off `/demos/you-preferences-v1`).
 *
 * The facts are changed by changing the likes, never by writing a value of
 * their own: a heart here is the card's heart (`state/verdict.ts`), so the
 * place leaves Saved too, and the You tab's facts recompute as it goes.
 *
 * The list is the one taken when the sheet opened. A place whose heart came
 * off stays on it, dimmed, so a mistaken tap can be put back; it is gone the
 * next time the sheet opens.
 */
import {
	Image,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from "react-native";
import type { LikedPlace } from "../../lib/you/liked-facts";
import { useSavedStore } from "../../state/saved";
import { clearLike, toggleLike } from "../../state/verdict";
import { colors, radii, redline } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { BottomSheet } from "../BottomSheet";
import { RedlineIcon } from "../cards/redline/RedlineChrome";

export function LikedPlacesSheet({
	places,
	onClose,
}: {
	/** What to list; null keeps the sheet closed. */
	places: readonly LikedPlace[] | null;
	onClose: () => void;
}) {
	const items = useSavedStore((s) => s.items);
	return (
		<BottomSheet visible={places !== null} detent="large" onClose={onClose}>
			<Text style={styles.title}>Places you liked</Text>
			<Text style={styles.sub}>
				What the You page says comes from these. Tap a heart to stop liking a
				place.
			</Text>
			<ScrollView contentContainerStyle={styles.list}>
				{(places ?? []).map((p) => {
					const on = items.some((x) => x.id === p.id);
					return (
						<View key={p.id} style={[styles.row, !on && styles.rowOff]}>
							<View style={styles.thumb}>
								{p.thumbUrl ? (
									<Image
										source={{ uri: p.thumbUrl }}
										style={StyleSheet.absoluteFill}
									/>
								) : null}
							</View>
							<View style={styles.text}>
								<Text style={styles.name} numberOfLines={1}>
									{p.title}
								</Text>
								<Text style={styles.line} numberOfLines={1}>
									{p.subtitle}
								</Text>
							</View>
							<Pressable
								style={styles.heart}
								onPress={() => {
									if (on) clearLike(p.id, p.kind);
									// Handed over as RECENT keeps a place, not with the facts.
									else
										toggleLike({
											id: p.id,
											kind: p.kind,
											title: p.title,
											subtitle: p.subtitle,
											...(p.thumbUrl ? { thumbUrl: p.thumbUrl } : {}),
											...(p.geoUnitId ? { geoUnitId: p.geoUnitId } : {}),
										});
								}}
								accessibilityRole="button"
								accessibilityState={{ selected: on }}
								accessibilityLabel={
									on ? `Stop liking ${p.title}` : `Like ${p.title}`
								}
							>
								<RedlineIcon
									name="heart"
									size={24}
									weight={on ? "fill" : "outline"}
									// The card's heart does the same: the fill font is set
									// larger and clips the heart's right edge without it.
									matchOutline
									color={on ? redline.saved : colors.ink3}
								/>
							</Pressable>
						</View>
					);
				})}
			</ScrollView>
		</BottomSheet>
	);
}

const styles = StyleSheet.create({
	title: {
		...textStyles.headline,
		color: colors.ink,
		paddingHorizontal: 20,
	},
	sub: {
		...textStyles.footnote,
		fontSize: 14,
		color: colors.ink2,
		paddingHorizontal: 20,
		paddingTop: 4,
		paddingBottom: 10,
	},
	list: { paddingHorizontal: 20, paddingBottom: 40 },
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 8,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
	},
	/** A heart taken off while the sheet is open: still here to put back. */
	rowOff: { opacity: 0.45 },
	thumb: {
		width: 64,
		height: 48,
		borderRadius: radii.tile,
		backgroundColor: colors.surface2,
		overflow: "hidden",
	},
	text: { flex: 1, minWidth: 0 },
	name: { ...textStyles.headline, color: colors.ink },
	line: { ...textStyles.footnote, fontSize: 14, color: colors.ink2 },
	heart: {
		width: 44,
		height: 44,
		alignItems: "center",
		justifyContent: "center",
	},
});
