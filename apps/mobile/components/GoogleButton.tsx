/**
 * Google's button by its branding rules: white, a grey outline, the
 * full-colour G, and "Sign in / up with Google".
 */
import { Image, Pressable, StyleSheet } from "react-native";
import { radii } from "../theme/tokens";
import { textStyles } from "../theme/typography";
import { Text } from "./Text";

const GOOGLE_G = require("../assets/google-g.png");

export function GoogleButton({
	label,
	onPress,
	disabled,
}: {
	label: string;
	onPress: () => void;
	disabled: boolean;
}) {
	return (
		<Pressable
			style={styles.btn}
			onPress={onPress}
			disabled={disabled}
			accessibilityRole="button"
		>
			<Image resizeMethod="resize" source={GOOGLE_G} style={styles.g} />
			<Text style={styles.txt}>{label}</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	btn: {
		height: 48,
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		gap: 10,
		backgroundColor: "#FFFFFF",
		borderWidth: 1,
		borderColor: "#747775",
		borderRadius: radii.btn,
	},
	g: { width: 18, height: 18 },
	txt: { ...textStyles.headline, color: "#1F1F1F" },
});
