/**
 * "Something wrong on this page?" — the last line of a community's page, a
 * city's and a metro area's (phase665; owner 2026-12-04: 「要做」; an area's
 * since phase1470). It opens the feedback
 * screen with the place named, so a wrong price, school or photo reaches us
 * with the page it was on. Anyone may send; no sign-in.
 */
import { router } from "expo-router";
import { Pressable, StyleSheet } from "react-native";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";

export function WrongOnPage({
	place,
}: {
	place:
		| { communityId: string; name: string }
		| { cityId: string; name: string }
		| { areaId: string; name: string };
}) {
	return (
		<Pressable
			onPress={() => router.push({ pathname: "/feedback", params: place })}
			accessibilityRole="button"
			hitSlop={8}
		>
			<Text style={styles.line}>Something wrong on this page? ›</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	line: {
		...textStyles.note,
		lineHeight: 18,
		color: colors.ink3,
		marginTop: 14,
	},
});
