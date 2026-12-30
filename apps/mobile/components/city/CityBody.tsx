/**
 * A city's page under its name (phase1326): what its Explore page holds and
 * what its feed card opens onto (`components/cards/CardPage.tsx`) — one body,
 * so the two cannot come to say different things.
 *
 * Since phase1551 it is a community's page, part for part: the Facts, then
 * the sections one under another (`CitySections.tsx`), then where to go on
 * from it. Until then it was badges of rankings, five small tiles that each
 * opened a sheet (phase1083) and a timeline of the city's history; a buyer
 * taps none of the figures (owner, 2026-12-30), so nothing that matters waits
 * behind one. The one sheet left is every school and the state ranks, behind
 * the link at Schools' corner — where he asked for it.
 */
import type { CityDetailDTO } from "@percho/shared/city";
import {
	SCHOOL_GRADE_NOTE,
	schoolWord,
	typicalShare,
} from "@percho/shared/school-grade";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { schoolsByLevel } from "../../lib/city/page";
import { linkGroups } from "../../lib/community/explore";
import { openLink } from "../../lib/open-link";
import { type ReviewStatus, fetchMyReview } from "../../lib/reviews/reviews";
import { useAuthStore } from "../../state/auth";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { BottomSheet } from "../BottomSheet";
import { Text } from "../Text";
import { CreditsFoot } from "../community/CreditsFoot";
import { Resources, parts } from "../community/ExploreParts";
import { FactsBlock } from "../community/Facts";
import { ReviewsSection } from "../community/ReviewsSection";
import { WrongOnPage } from "../community/WrongOnPage";
import { SchoolLadder } from "./CityCharts";
import { CitySections } from "./CitySections";

/**
 * The sheet's row for a school: its name, how far it is, its standing — and
 * the school's own website one tap away where it has one (owner 2026-11-24:
 * "这些地方有官网的可以直接放链接").
 */
function PlaceRow({
	name,
	site,
	aside,
	figure,
}: {
	name: string;
	site?: string | undefined;
	aside?: string | undefined;
	/** A "Top N%" share, in its fixed column. */
	figure: string;
}) {
	return (
		<Pressable
			style={({ pressed }) => [styles.placeRow, pressed && styles.pressed]}
			onPress={() => site && void openLink(site)}
			disabled={!site}
			accessibilityRole={site ? "link" : "text"}
		>
			<Text style={parts.rowName} numberOfLines={1}>
				{name}
				{!!site && <Text style={styles.linkMark}> ↗</Text>}
			</Text>
			{!!aside && <Text style={parts.rowAside}>{aside}</Text>}
			<Text style={[parts.rowFigure, parts.rowShare]}>{figure}</Text>
		</Pressable>
	);
}

/** A city's own pages lead its links; where people talk about it comes last. */
const CITY_LINK_ORDER = [
	"City",
	"Homes",
	"Schools",
	"Safety",
	"Articles",
	"Community",
];

export function CityBody({
	data,
}: {
	data: CityDetailDTO;
}) {
	const [schools, setSchools] = useState(false);
	// The signed-in person's own review of the city, in any status — as on the
	// community page, so the field can say "waiting to be read".
	const uid = useAuthStore((st) => st.session?.user.id);
	const [myStatus, setMyStatus] = useState<ReviewStatus | null>(null);
	const cityId = data.id;
	useEffect(() => {
		if (!uid) return;
		let alive = true;
		fetchMyReview(uid, { kind: "city", id: cityId })
			.then((mine) => alive && setMyStatus(mine?.status ?? null))
			.catch(() => {});
		return () => {
			alive = false;
		};
	}, [uid, cityId]);
	const resources = useMemo(
		() => linkGroups(data.links, CITY_LINK_ORDER),
		[data.links],
	);

	const allSchools = data.allSchools ?? [];
	const typical = typicalShare(allSchools);
	const typicalWord = typical === null ? null : schoolWord(typical);

	return (
		<>
			{/* What a mover would learn of the city only after living there, before
			    the figures, as on a community's page (phase1396; owner 2026-12-28,
			    of a city's page printing its Facts: 「好」). */}
			{data.facts && (
				<FactsBlock name={data.name} slug={data.slug} facts={data.facts} />
			)}

			<CitySections data={data} onSchools={() => setSchools(true)} />

			<Resources groups={resources} />

			{/* Reviews at the foot, as on a community's page (owner
			    2026-11-22: "最底下还是要有review 部分"). */}
			<ReviewsSection
				reviews={data.reviews}
				myStatus={myStatus}
				onWrite={() => {
					if (!uid) {
						router.push("/auth");
						return;
					}
					router.push({
						pathname: "/community/review",
						params: { id: data.id, name: data.name, kind: "city" },
					});
				}}
				onUpload={() => {
					if (!uid) {
						router.push("/auth");
						return;
					}
					router.push({
						pathname: "/contribute",
						params: { cityId: data.id, name: data.name },
					});
				}}
			/>

			<CreditsFoot
				sources={data.sources.map((src) => src.name).join(" · ")}
				google={data.credits.google}
				commons={data.credits.commons}
				// Beside it, not under, as on a community's page.
				beside={<WrongOnPage place={{ cityId: data.id, name: data.name }} />}
			/>

			<BottomSheet
				visible={schools}
				detent="large"
				onClose={() => setSchools(false)}
			>
				<ScrollView
					contentContainerStyle={styles.sheet}
					showsVerticalScrollIndicator={false}
				>
					<Text style={styles.sheetTitle}>Schools</Text>
					<SchoolLadder education={data.education} />
					{/* Every school, not only the ones a publisher ranked. A
					    different measure from the ranks above, and it says so. */}
					{allSchools.length > 0 && (
						<>
							<Text style={styles.sheetHead}>
								All {allSchools.length} in and around {data.name}
							</Text>
							<Text style={styles.sheetCaption}>
								Where each stands among Georgia's schools at its level, by state
								test results. Miles are from the city's centre. Nearby schools —
								not an attendance zone.
							</Text>
							{/* The feed card's schools word (a letter from phase404.17
							    to phase1100), with what it is a word for. */}
							{typicalWord && (
								<Text style={styles.sheetCaption}>
									The typical one is in the top {typical}% — {typicalWord}.{" "}
									{SCHOOL_GRADE_NOTE}
								</Text>
							)}
							{schoolsByLevel(allSchools).map((g) => (
								<View key={g.heading} style={styles.sheetGap}>
									<Text style={styles.sheetRowKind}>{g.heading}</Text>
									{g.schools.map((sc) => (
										<PlaceRow
											key={sc.name}
											name={sc.name}
											site={sc.site}
											aside={
												sc.miles !== undefined ? `${sc.miles} mi` : undefined
											}
											figure={`Top ${sc.share}%`}
										/>
									))}
								</View>
							))}
						</>
					)}
				</ScrollView>
			</BottomSheet>
		</>
	);
}

const styles = StyleSheet.create({
	sheet: { paddingHorizontal: 18, paddingTop: 6, paddingBottom: 36 },
	sheetTitle: { ...textStyles.title2, color: colors.ink, marginBottom: 12 },
	sheetGap: { marginTop: 12 },
	sheetHead: { ...textStyles.headline, color: colors.ink, marginTop: 22 },
	pressed: { opacity: 0.6 },
	/** A sheet row that may be a link: tall enough to tap. */
	placeRow: {
		flexDirection: "row",
		alignItems: "baseline",
		gap: 10,
		paddingVertical: 7,
	},
	linkMark: { color: colors.accent },
	sheetRowKind: { ...textStyles.note, color: colors.ink2 },
	sheetCaption: { ...textStyles.note, color: colors.ink2, marginTop: 10 },
});
