/**
 * A 55+ community's mark on its page's band: "55+" in a white outline after
 * the city, on the city's own line (phase1246).
 *
 *     Del Webb at Chateau Elan
 *     Braselton, GA (55+)             [9 homes for sale ›]
 *
 * Owner 2026-12-24, of the mark and its rule on a row of their own: 「能不要
 * 单独占一行吗」, and A on `/demos/fifty-five-plus-v2`. So the band is as tall as
 * any other, and what the mark stands on — the sentence of the community's own
 * page, and that page — is on a sheet when it is touched.
 *
 * The age is a rule of the place (`profile.age`), the one thing about who may
 * live there that is said; only a community whose own page says it has one.
 */
import type { CommunityProfile } from "@percho/shared/community-profile";
import { useState } from "react";
import { Pressable, StyleSheet, View, Text as WrittenText } from "react-native";
import { openLink } from "../../lib/open-link";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { BottomSheet } from "../BottomSheet";
import { Text } from "../Text";

export function AgeMark({
	age,
}: {
	age: NonNullable<CommunityProfile["age"]>;
}) {
	const [open, setOpen] = useState(false);
	return (
		<>
			<Pressable
				style={styles.mark}
				onPress={() => setOpen(true)}
				hitSlop={10}
				accessibilityRole="button"
				accessibilityLabel={`${age.min}+ community`}
			>
				<Text style={styles.markText}>{`${age.min}+`}</Text>
			</Pressable>
			<BottomSheet visible={open} onClose={() => setOpen(false)}>
				<View style={styles.body}>
					<Text style={styles.title}>{`${age.min}+ community`}</Text>
					<Text style={styles.line}>
						{`Age-restricted: for residents ${age.min} and older.`}
					</Text>
					{/* The page's own sentence, as it wrote it: never translated. */}
					<WrittenText style={styles.rule}>{`“${age.rule}”`}</WrittenText>
					<Pressable
						onPress={() => void openLink(age.source)}
						hitSlop={8}
						accessibilityRole="link"
					>
						<Text style={styles.link}>The community's own page ↗</Text>
					</Pressable>
				</View>
			</BottomSheet>
		</>
	);
}

const styles = StyleSheet.create({
	mark: {
		height: 22,
		paddingHorizontal: 8,
		borderRadius: 11,
		borderWidth: 1.5,
		borderColor: colors.onBand,
		alignItems: "center",
		justifyContent: "center",
	},
	markText: {
		...textStyles.footnote,
		fontSize: 13,
		fontWeight: "700",
		color: colors.onBand,
	},
	body: { paddingHorizontal: 18, paddingTop: 6, paddingBottom: 36 },
	title: { ...textStyles.title2, color: colors.ink, marginBottom: 12 },
	line: { ...textStyles.body, color: colors.ink },
	rule: { ...textStyles.footnote, color: colors.ink2, marginTop: 10 },
	link: { ...textStyles.footnote, color: colors.accent, marginTop: 14 },
});
