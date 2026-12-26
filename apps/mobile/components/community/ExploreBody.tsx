/**
 * The community explore page for a community that has a profile (phase339):
 * tiles. (It opened on up to six verdict lines until phase373, when the owner
 * had the intro under the name removed.)
 *
 * Owner 2026-11-15 asked for "信息量 … real insights … 不要太多文字 多一点图表",
 * then said of the eight-section answer "太长了 没人会看这么多". So the page is
 * one screen. A tile is a finding — a figure or a word, one small chart, at
 * most one line — and tapping it opens the chart that proves it
 * (`ExploreSheets.tsx`). Nobody has to open a sheet to get the page.
 *
 * The tiles are small, two across, ONE figure and one line each (phase1083,
 * owner 2026-12-20 「全部按照推荐的做」 on `/demos/app-subtraction-v1`). From
 * phase390 each had grown to a full row — cells, rings, bars, a donut — that
 * its sheet drew again, and the page was no longer a screen. What each says
 * is `exploreTiles` (`lib/community/explore.ts`); this only draws them.
 *
 * A tile is drawn only when its block exists: a profile is researched one
 * block at a time, and the nearby tile comes from the film, not the profile.
 */
import type { CommunityProfile } from "@percho/shared/community-profile";
import { GLANCE_TOPICS, type GlanceTopic } from "@percho/shared/glance";
import type { TourSegment } from "@percho/shared/tour-buckets";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import {
	type ExploreTile,
	type ExploreTileKey,
	axisTop,
	exploreTiles,
	linkGroups,
	localDay,
	nearbyStops,
	upcomingEvents,
} from "../../lib/community/explore";
import { colors } from "../../theme/tokens";
import { BottomSheet } from "../BottomSheet";
import { Lines } from "./ExploreCharts";
import { GAP, PAGE_PAD, Resources, Tile, parts } from "./ExploreParts";
import { ExploreSheet } from "./ExploreSheets";
import { FactsBlock } from "./Facts";

/** Sheets tall enough to need most of the screen; the rest open half-way. */
const TALL: ReadonlySet<ExploreTileKey> = new Set([
	"cost",
	"schools",
	"homeValue",
	"dues",
]);

/** The tile each topic of a feed figure names (`@percho/shared/glance`). */
const TILE_FOR_TOPIC: Record<GlanceTopic, ExploreTileKey> = {
	safety: "safety",
	schools: "schools",
	convenience: "nearby",
	potential: "homeValue",
	cost: "cost",
};

/**
 * The sheet the page opens on, when it was reached from a figure under the
 * feed card (phase378) — and only for a tile this profile draws, so a figure
 * can never open an empty sheet.
 */
function tileToOpen(
	open: string | undefined,
	tiles: readonly ExploreTile[],
): ExploreTileKey | null {
	const topic = GLANCE_TOPICS.find((t) => t === open);
	if (!topic) return null;
	const key = TILE_FOR_TOPIC[topic];
	return tiles.some((t) => t.key === key) ? key : null;
}

export function ExploreBody({
	profile,
	place,
	segments,
	width,
	open,
	beforeResources,
}: {
	profile: CommunityProfile;
	/** The community, for its facts' sheet; absent, the facts are not drawn. */
	place?: { name: string; slug: string } | undefined;
	segments: readonly TourSegment[] | undefined;
	/** What the page is laid out in, its side padding included. */
	width: number;
	/** A feed figure's topic: the page opens on that tile's sheet. */
	open?: string | undefined;
	/** Drawn between the cards and Resources — "You may also like" (phase470). */
	beforeResources?: React.ReactNode;
}) {
	// Floored, so two halves and their gap never round up past the row.
	const half = Math.floor((width - PAGE_PAD * 2 - GAP) / 2);

	const nearby = useMemo(() => nearbyStops(segments), [segments]);
	const events = useMemo(
		() => upcomingEvents(profile.events, localDay(new Date())),
		[profile.events],
	);
	// The verdict lines under the name and the "Residents say" tile are not
	// drawn (owner 2026-11-22: "去掉 … explore下面的简介", "resident say没啥价值
	// 去掉"). `profile.verdict` and `profile.words` are still stored: build 12
	// reads them.
	const tiles = useMemo(
		() => exploreTiles(profile, nearby, events),
		[profile, nearby, events],
	);
	const [sheet, setSheet] = useState<ExploreTileKey | null>(() =>
		tileToOpen(open, tiles),
	);
	const { homeValue } = profile;
	const resources = useMemo(() => linkGroups(profile.links), [profile.links]);

	return (
		<>
			{/* What research found about the place itself, before the figures
			    (phase1210; owner 2026-12-23: 「喜欢codex那个facts 甚至可以放到
			    explore页面里」, and 「可以」 to this place for it). */}
			{place && profile.facts && (
				<FactsBlock name={place.name} slug={place.slug} facts={profile.facts} />
			)}
			{/* Two across; an odd one out stays half the row, at the left. */}
			<View style={parts.grid}>
				{tiles.map((t) => (
					<Tile
						key={t.key}
						label={t.label}
						figure={t.figure}
						line={t.line}
						width={half}
						onPress={() => setSheet(t.key)}
					>
						{/* The one chart left on the page: the place's line against
						    its baseline's, small. The sheet draws it with its axis. */}
						{t.key === "homeValue" && homeValue && (
							<View style={styles.spark}>
								<Lines
									height={24}
									max={axisTop(
										homeValue.series.flatMap((p) => [p.value, p.baseline]),
									)}
									series={[
										{
											values: homeValue.series.map((p) => p.baseline),
											color: colors.seriesMuted,
											weight: 1.5,
										},
										{
											values: homeValue.series.map((p) => p.value),
											color: colors.accent,
											weight: 2,
											endDot: true,
										},
									]}
								/>
							</View>
						)}
					</Tile>
				))}
			</View>

			{beforeResources}

			<Resources groups={resources} />

			<BottomSheet
				visible={sheet !== null}
				detent={sheet && TALL.has(sheet) ? "large" : "medium"}
				onClose={() => setSheet(null)}
			>
				{sheet && (
					<ExploreSheet
						which={sheet}
						profile={profile}
						nearby={nearby}
						events={events}
					/>
				)}
			</BottomSheet>
		</>
	);
}

const styles = StyleSheet.create({
	// Clear of the end dot, which sits half outside the chart's box.
	spark: { marginTop: 8, marginRight: 5 },
});
