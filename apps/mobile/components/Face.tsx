/** A person as a round photo, or their initials when there is none. */
import { Image, StyleSheet, Text, View } from "react-native";
import { colors } from "../theme/tokens";

function initials(name: string): string {
	return name
		.trim()
		.split(/\s+/)
		.slice(0, 2)
		.map((w) => w.charAt(0).toUpperCase())
		.join("");
}

export function Face({
	name,
	photoUrl,
	size,
}: {
	name: string;
	photoUrl: string | null;
	size: number;
}) {
	const shape = { width: size, height: size, borderRadius: size / 2 };
	return photoUrl ? (
		<Image resizeMethod="resize" source={{ uri: photoUrl }} style={shape} />
	) : (
		<View style={[shape, styles.initials]}>
			<Text
				style={[
					styles.txt,
					{ fontSize: Math.max(12, Math.round(size * 0.36)) },
				]}
			>
				{initials(name)}
			</Text>
		</View>
	);
}

const styles = StyleSheet.create({
	initials: {
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: colors.ink2,
	},
	txt: { fontWeight: "700", color: colors.onBand },
});
