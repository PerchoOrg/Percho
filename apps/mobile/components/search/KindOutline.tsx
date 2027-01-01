/**
 * The outline of a place's card on Search, in its kind's colour, and thick on
 * the card that is up: the rail's under the map, and a typed search's (phase1652;
 * owner, 2027-01-01, A of `/demos/card-colours-v2`: 「把整个那个大框变成边框变变
 * 个颜色」). A card that is no place, a school or a name with no tour, has the
 * grey hairline.
 *
 * Laid over the card and not its own border, so a thicker one moves nothing in
 * it.
 */
import { StyleSheet, View } from "react-native";
import { type KindWord, colors, kindLine, radii } from "../../theme/tokens";

export function KindOutline({
	kind,
	up,
}: {
	kind?: KindWord | undefined;
	/** Its mark on the map is the one picked out. */
	up: boolean;
}) {
	return (
		<View
			pointerEvents="none"
			style={[
				styles.outline,
				kind && { borderWidth: 1.5, borderColor: kindLine[kind] },
				up && styles.up,
			]}
		/>
	);
}

const styles = StyleSheet.create({
	outline: {
		...StyleSheet.absoluteFill,
		borderRadius: radii.tile,
		borderWidth: 1,
		borderColor: colors.border,
	},
	up: { borderWidth: 3 },
});
