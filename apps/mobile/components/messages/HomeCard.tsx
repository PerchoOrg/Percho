/**
 * A home in a conversation (phase1172; owner, 2026-12-22: 「这里应该允许能分享房子
 * 本身」, then 「做」 on `/demos/client-chat-v2`): its photo, price, rooms and
 * address, and under them the listing brokerage and FMLS number the IDX rules
 * ask for beside a home. It opens the home's page, which carries FMLS's terms.
 * Nothing is said about the home beyond the listing's own figures.
 */
import { fmlsNumberLabel } from "@percho/shared/fmls";
import type { MessageHome } from "@percho/shared/messages";
import { router } from "expo-router";
import {
	Image,
	Text as NativeText,
	Pressable,
	type StyleProp,
	StyleSheet,
	View,
	type ViewStyle,
} from "react-native";
import { homeLines } from "../../lib/place/lines";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";

/** The home's figures and the credit FMLS wants with them, as lines. */
export function homeWords(home: MessageHome) {
	const lines = homeLines({
		address: home.address ?? "",
		city: "",
		...(home.price ? { price: home.price } : {}),
		...(home.beds ? { beds: home.beds } : {}),
		...(home.baths ? { baths: home.baths } : {}),
		...(home.sqft ? { sqft: home.sqft } : {}),
	});
	return {
		price: lines.price ?? null,
		figures: lines.figures.join(" · "),
		where: [home.address, home.community].filter(Boolean).join(" · "),
		courtesy: [
			home.office ? `Listing courtesy of ${home.office}` : null,
			fmlsNumberLabel(home.mls),
		]
			.filter(Boolean)
			.join(" · "),
	};
}

export function HomeCard({
	home,
	style,
}: {
	home: MessageHome;
	style?: StyleProp<ViewStyle>;
}) {
	const w = homeWords(home);
	return (
		<Pressable
			style={[styles.card, style]}
			onPress={() =>
				router.push({ pathname: "/listing/[id]", params: { id: home.id } })
			}
			accessibilityRole="button"
		>
			{home.photo ? (
				<Image
					resizeMethod="resize"
					source={{ uri: home.photo }}
					style={styles.photo}
				/>
			) : null}
			<View style={styles.text}>
				{w.price ? <Text style={styles.price}>{w.price}</Text> : null}
				{w.figures ? <Text style={styles.figures}>{w.figures}</Text> : null}
				{w.where ? (
					<NativeText style={styles.where} numberOfLines={2}>
						{w.where}
					</NativeText>
				) : null}
				{w.courtesy ? (
					<NativeText style={styles.courtesy}>{w.courtesy}</NativeText>
				) : null}
			</View>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	card: {
		width: 236,
		borderRadius: 16,
		borderWidth: 1,
		borderColor: colors.border,
		overflow: "hidden",
	},
	photo: { height: 132, backgroundColor: colors.surface2 },
	text: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 11 },
	price: { ...textStyles.headline, color: colors.ink },
	figures: { ...textStyles.footnote, color: colors.ink, marginTop: 2 },
	where: { ...textStyles.footnote, color: colors.ink2, marginTop: 2 },
	courtesy: {
		...textStyles.note,
		fontSize: 11,
		color: colors.ink3,
		marginTop: 6,
	},
});
