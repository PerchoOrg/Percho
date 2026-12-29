/**
 * The body of a metro area's page (phase1461), under its film and its name:
 *
 *     $403K        32 min       47            116        the card's four figures
 *     median price avg commute  days at 90°F  wet days…  and who says them
 *
 *     Where to live                 the area's parts: what each is known for,
 *       Northside …                 and its cities — one with a page opens it
 *
 *     Homes · Schools · Work …      its Facts, a block a group, in the order
 *                                   they arrive
 *
 * Little here is drawn for the area alone: the figures are a row of four as
 * its card has them, a part's cities its chips, and each group of Facts
 * the block a city's page prints (`FactsBlock`) under the group's heading. A
 * page with no parts or no facts is shorter; none of it is filled in.
 */
import type { AreaDetailDTO, AreaPart } from "@percho/shared/area";
import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import {
	factGroupTitle,
	factSections,
	figureSources,
} from "../../lib/area/page";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";
import { FactsBlock } from "../community/Facts";

function Part({ part }: { part: AreaPart }) {
	return (
		<View style={styles.part}>
			<Text style={styles.partName}>{part.name}</Text>
			{!!part.knownFor && <Text style={styles.partFor}>{part.knownFor}</Text>}
			{part.cities.length > 0 && (
				<View style={styles.chips}>
					{part.cities.map((c) =>
						c.slug ? (
							<Pressable
								key={c.name}
								style={({ pressed }) => [
									styles.chip,
									styles.chipLink,
									pressed && styles.dim,
								]}
								onPress={() => router.push(`/city/${c.slug}`)}
								accessibilityRole="link"
								accessibilityLabel={c.name}
							>
								<Text style={[styles.chipTxt, styles.chipLinkTxt]}>
									{c.name} ›
								</Text>
							</Pressable>
						) : (
							// A city with no page of its own on Percho: its name.
							<View key={c.name} style={styles.chip}>
								<Text style={styles.chipTxt}>{c.name}</Text>
							</View>
						),
					)}
				</View>
			)}
		</View>
	);
}

export function AreaBody({ data }: { data: AreaDetailDTO }) {
	const figures = data.figures ?? [];
	const parts = data.parts ?? [];
	const sources = figureSources(figures);
	const { sides, rest } = factSections(data.facts ?? [], parts.length > 0);
	return (
		<>
			{figures.length > 0 && (
				<View style={styles.figures}>
					{/* The card's own row of four, as the feed prints it over the film: the
					    community page's band sets a label in capitals in a narrow box, and
					    "AVG COMMUTE" broke inside the word. */}
					<View style={styles.figureRow}>
						{figures.map((f, i) => (
							<View
								key={f.label}
								style={[styles.figure, i > 0 && styles.figureRule]}
							>
								<Text
									style={styles.figureValue}
									numberOfLines={1}
									adjustsFontSizeToFit
								>
									{f.value}
								</Text>
								<Text style={styles.figureLabel} numberOfLines={2}>
									{f.label}
								</Text>
							</View>
						))}
					</View>
					{sources.length > 0 && (
						<Text style={styles.sources}>Sources: {sources.join(" · ")}</Text>
					)}
				</View>
			)}

			{parts.length > 0 && (
				<>
					<Text style={styles.sectionHead}>Where to live</Text>
					{parts.map((p) => (
						<Part key={p.name} part={p} />
					))}
					{sides && (
						<FactsBlock name={data.name} slug={data.slug} facts={sides} />
					)}
				</>
			)}

			{rest.map((g) => (
				<FactsBlock
					key={g.topic}
					title={factGroupTitle(g.topic)}
					name={data.name}
					slug={data.slug}
					facts={g}
				/>
			))}
		</>
	);
}

const styles = StyleSheet.create({
	figures: { marginTop: 18 },
	figureRow: { flexDirection: "row" },
	figure: { flex: 1, paddingHorizontal: 8 },
	figureRule: {
		borderLeftWidth: StyleSheet.hairlineWidth,
		borderLeftColor: colors.border,
	},
	figureValue: {
		fontSize: 20,
		fontWeight: "700",
		color: colors.band,
		letterSpacing: -0.3,
	},
	figureLabel: { ...textStyles.note, color: colors.ink3, marginTop: 2 },
	sources: { ...textStyles.note, color: colors.ink3, marginTop: 8 },
	// The city page's section head.
	sectionHead: {
		...textStyles.sectionHead,
		color: colors.ink,
		marginTop: 26,
		marginBottom: 10,
	},
	part: {
		paddingVertical: 12,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	partName: { ...textStyles.headline, color: colors.ink },
	partFor: {
		...textStyles.footnote,
		lineHeight: 20,
		color: colors.ink2,
		marginTop: 3,
	},
	// The community page's chips.
	chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
	chip: {
		paddingHorizontal: 11,
		paddingVertical: 7,
		borderRadius: radii.pill,
		backgroundColor: colors.surface,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
	},
	chipLink: { borderColor: colors.accent },
	chipTxt: { ...textStyles.footnote, fontSize: 16, color: colors.ink },
	chipLinkTxt: { color: colors.accent, fontWeight: "600" },
	dim: { opacity: 0.6 },
});
