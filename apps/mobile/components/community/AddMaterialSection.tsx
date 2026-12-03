/**
 * "Add photos or videos of <place>" on a community's Explore page and a
 * city's (phase646; owner 2026-12-03: 「每个city 和community卡 explore页面要有
 * 上传更多照片和视频的地方」).
 *
 * It opens `/contribute` with the place already named — material for
 * Percho's own video of it, with the sender's name if they like (phase516).
 * Agents land there too: from here the place is fixed, and an agent's
 * Spotlight starts from its own screen. Signed out → sign in first.
 *
 * Heading "Add more community photos" / "Add more city photos" (owner,
 * phase646.1: 「title变成 Add more community/city photos」); the button
 * says "Contribute" (phase646.2: 「改成contribute吧」).
 */
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { haptics } from "../../lib/haptics";
import { useAuthStore } from "../../state/auth";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { CameraGlyph } from "../CameraGlyph";

export function AddMaterialSection({
	kind,
	id,
	name,
}: {
	kind: "community" | "city";
	id: string;
	name: string;
}) {
	const signedIn = useAuthStore((s) => !!s.session);
	const open = () => {
		if (!signedIn) {
			router.push("/auth");
			return;
		}
		router.push({
			pathname: "/contribute",
			params:
				kind === "city" ? { cityId: id, name } : { communityId: id, name },
		});
	};

	return (
		<View style={styles.block}>
			<Text style={styles.head}>{`Add more ${kind} photos`}</Text>
			<Pressable
				onPress={open}
				onPressIn={() => haptics.press()}
				accessibilityRole="button"
				style={({ pressed }) => [styles.card, pressed && styles.pressed]}
			>
				<View style={styles.row}>
					<CameraGlyph />
					<Text style={styles.label}>{`Contribute photos or videos of ${name}`}</Text>
				</View>
				<Text style={styles.sub}>
					{`They go into ${name}’s video on Percho — with your name, if you like.`}
				</Text>
			</Pressable>
		</View>
	);
}

const styles = StyleSheet.create({
	block: { marginTop: 20, gap: 8 },
	head: { ...textStyles.sectionHead, color: colors.ink },
	card: {
		backgroundColor: colors.surface2,
		borderRadius: radii.btn,
		paddingHorizontal: 14,
		paddingVertical: 14,
		gap: 6,
	},
	pressed: { opacity: 0.7 },
	row: { flexDirection: "row", alignItems: "center", gap: 10 },
	label: { ...textStyles.headline, color: colors.ink, flexShrink: 1 },
	sub: { ...textStyles.footnote, color: colors.ink2 },
});
