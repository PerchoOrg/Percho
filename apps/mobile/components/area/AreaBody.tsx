import type { AreaDetailDTO } from "@percho/shared/area";
/**
 * The body of a metro area's page, under its film and its name — a city's
 * page, part for part (owner 2026-12-29: 「explore页面需要整体和city community
 * 保持一致」):
 *
 *     Facts                All 23 ›     every fact of the area, one block
 *
 *     Where to live ›   Cost ›          tiles of one figure and one line,
 *     5 parts           $403K           two across; each opens its sheet
 *     Commute ›         Weather ›
 *     32 min            47 days
 *
 *     Tools                             the area's official sites
 *     Reviews                           what residents wrote, and the field
 *     Sources ›                         who says the figures
 *     Something wrong on this page? ›
 *
 * Three rulings of his on the page before this one (2026-12-29, phase1470):
 *
 *   · on its tiles: 「注意不要为了加方块而加」 — four tiles, each only when it
 *     has something real behind it. Schools and Life were tiles with no
 *     figure, counting facts ("4 facts"); they are gone.
 *   · on those two: 「已经有facts all 不要重复信息」 — no fact is in any sheet.
 *     The one Facts block with its "All N ›" is the only place they are; a
 *     sheet opens what the Facts do not hold, the tile's figure one step
 *     finer: by county, by month (`AreaDetailDTO.detail`).
 *   · on what a city's page has and this one lacked: 「都做」 — Tools, the
 *     reviews with their field, "Something wrong on this page?", and on the
 *     screen the photos, Map, Share and the band's "Browse cities"
 *     (`app/area/[slug].tsx`).
 *
 * Nothing here is drawn for the area alone: the block is `FactsBlock`, the
 * tiles `Tile` in the city's grid, a sheet is set in the community sheets'
 * own blocks and rows (`sheetParts`), and the foot is the city's components
 * in the city's order. Which tiles there are and what each sheet holds is
 * `areaTiles`.
 *
 * No "Upload photos or videos" under the reviews: an upload is filed under a
 * community or a city (`/api/mobile/contributions`), and an area is neither.
 */
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import {
	AREA_TILE_KEYS,
	type AreaTile,
	type AreaTileKey,
	allFacts,
	areaTiles,
	figureSources,
} from "../../lib/area/page";
import { linkGroups } from "../../lib/community/explore";
import { openPlace } from "../../lib/place/open-card";
import { type ReviewStatus, fetchMyReview } from "../../lib/reviews/reviews";
import { useAuthStore } from "../../state/auth";
import { colors } from "../../theme/tokens";
import { BottomSheet } from "../BottomSheet";
import { Text } from "../Text";
import { CreditsFoot } from "../community/CreditsFoot";
import {
	GAP,
	PAGE_PAD,
	Resources,
	Tile,
	parts,
} from "../community/ExploreParts";
import { sheetParts } from "../community/ExploreSheets";
import { FactsBlock } from "../community/Facts";
import { ReviewsSection } from "../community/ReviewsSection";
import { WrongOnPage } from "../community/WrongOnPage";

/** The area's own body leads its links, as a city's own pages lead a city's. */
const AREA_LINK_ORDER = ["Area", "Getting around", "Costs", "Schools"];

/**
 * What a tile's sheet holds, top to bottom: the parts, the tile's figures
 * with who says them, then the figure by county or by month.
 */
function AreaSheet({
	tile,
	onCity,
}: { tile: AreaTile; onCity: (slug: string) => void }) {
	const { figures, rows, months } = tile.sheet;
	const sources = figureSources(figures);
	return (
		<ScrollView
			contentContainerStyle={sheetParts.body}
			showsVerticalScrollIndicator={false}
		>
			<Text style={sheetParts.title}>{tile.label}</Text>
			{tile.sheet.parts.map((p) => (
				<View key={p.name} style={sheetParts.block}>
					<Text style={sheetParts.rowTitle}>{p.name}</Text>
					{!!p.knownFor && <Text style={sheetParts.rowNote}>{p.knownFor}</Text>}
					{p.cities.map((c) => {
						const { slug } = c;
						return (
							// A city with a page of its own on Percho opens it; another is its name.
							<Pressable
								key={c.name}
								style={({ pressed }) => [
									sheetParts.rankRow,
									pressed && styles.pressed,
								]}
								onPress={() => slug && onCity(slug)}
								disabled={!slug}
								accessibilityRole={slug ? "link" : "text"}
							>
								<Text style={parts.rowName} numberOfLines={1}>
									{c.name}
									{!!slug && <Text style={styles.linkMark}> ›</Text>}
								</Text>
							</Pressable>
						);
					})}
				</View>
			))}
			{figures.length > 0 && (
				<View style={sheetParts.block}>
					{figures.map((f) => (
						<View key={f.label} style={sheetParts.rankRow}>
							<Text style={sheetParts.rowNote}>{f.label}</Text>
							<Text style={[sheetParts.rankValue, sheetParts.homesValue]}>
								{f.value}
							</Text>
						</View>
					))}
					{sources.length > 0 && (
						<Text style={sheetParts.caption}>
							Sources: {sources.join(" · ")}
						</Text>
					)}
				</View>
			)}
			{rows && (
				<View style={sheetParts.block}>
					<Text style={sheetParts.group}>{rows.caption}</Text>
					{rows.rows.map((r) => (
						<View key={r.name} style={sheetParts.rankRow}>
							<Text style={parts.rowName} numberOfLines={1}>
								{r.name}
							</Text>
							<Text style={sheetParts.rankValue}>{r.value}</Text>
						</View>
					))}
					{!!rows.source && (
						<Text style={sheetParts.caption}>Sources: {rows.source}</Text>
					)}
				</View>
			)}
			{months && (
				<View style={sheetParts.block}>
					<Text style={sheetParts.group}>By month</Text>
					{/* The heads over their columns, in the rows' own measure. */}
					<View style={sheetParts.rankRow}>
						<View style={styles.name} />
						<Text style={[sheetParts.group, styles.cell, styles.head]}>
							High °F
						</Text>
						<Text style={[sheetParts.group, styles.cell, styles.head]}>
							Low °F
						</Text>
						<Text style={[sheetParts.group, styles.cell, styles.head]}>
							Wet days
						</Text>
					</View>
					{months.rows.map((r) => (
						<View key={r.month} style={sheetParts.rankRow}>
							<Text style={parts.rowName}>{r.month}</Text>
							<Text style={[sheetParts.rankValue, styles.cell]}>{r.high}</Text>
							<Text style={[sheetParts.rankValue, styles.cell]}>{r.low}</Text>
							<Text style={[sheetParts.rankValue, styles.cell]}>
								{r.wetDays}
							</Text>
						</View>
					))}
					{!!months.source && (
						<Text style={sheetParts.caption}>Sources: {months.source}</Text>
					)}
				</View>
			)}
		</ScrollView>
	);
}

export function AreaBody({
	data,
	width,
	open,
}: {
	data: AreaDetailDTO;
	/** What the body is laid out in: the screen. */
	width: number;
	/** A tile's key: the page opens on that tile's sheet. */
	open?: string | undefined;
}) {
	const [sheet, setSheet] = useState<AreaTileKey | null>(null);
	const tiles = useMemo(() => areaTiles(data), [data]);
	const facts = useMemo(() => allFacts(data.facts ?? []), [data.facts]);
	const sources = figureSources(data.figures ?? []).join(" · ");
	const resources = useMemo(
		() => linkGroups(data.links, AREA_LINK_ORDER),
		[data.links],
	);

	// The signed-in person's own review of the area, in any status — as on a
	// city's page, so the field can say "waiting to be read". An answer cached
	// from before the area had an id takes no review.
	const uid = useAuthStore((st) => st.session?.user.id);
	const [myStatus, setMyStatus] = useState<ReviewStatus | null>(null);
	const areaId = data.id;
	useEffect(() => {
		if (!uid || !areaId) return;
		let alive = true;
		fetchMyReview(uid, { kind: "area", id: areaId })
			.then((mine) => alive && setMyStatus(mine?.status ?? null))
			.catch(() => {});
		return () => {
			alive = false;
		};
	}, [uid, areaId]);

	// As a city's page: open the sheet of the tile named, once the area is in
	// — and only a tile the page draws.
	useEffect(() => {
		const key = AREA_TILE_KEYS.find((k) => k === open);
		if (key && tiles.some((t) => t.key === key)) setSheet(key);
	}, [tiles, open]);

	// Floored, so two halves and their gap never round up past the row.
	const half = Math.floor((width - PAGE_PAD * 2 - GAP) / 2);
	const opened = tiles.find((t) => t.key === sheet);

	return (
		<>
			{/* Every fact of the area in one block, before the figures, as on a
			    city's page — and nowhere else on the page. */}
			<FactsBlock name={data.name} slug={data.slug} facts={facts} />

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
					/>
				))}
			</View>

			<Resources groups={resources} />

			{/* Reviews at the foot, as on a city's page. */}
			{areaId && (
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
							params: { id: areaId, name: data.name, kind: "area" },
						});
					}}
				/>
			)}

			{/* The film's photo credits are on the film; the DTO carries none. */}
			{!!sources && <CreditsFoot sources={sources} google={[]} />}
			{areaId && <WrongOnPage place={{ areaId, name: data.name }} />}

			<BottomSheet
				visible={sheet !== null}
				detent="large"
				onClose={() => setSheet(null)}
			>
				{opened && (
					<AreaSheet
						tile={opened}
						onCity={(slug) => {
							setSheet(null);
							void openPlace([], `/city/${slug}`, "feed");
						}}
					/>
				)}
			</BottomSheet>
		</>
	);
}

const styles = StyleSheet.create({
	pressed: { opacity: 0.6 },
	// The city sheets' mark on a row that is a link.
	linkMark: { color: colors.accent },
	/** Over the months' names: what the three columns leave. */
	name: { flex: 1, minWidth: 0 },
	/** A month's figure in its column, under its head. */
	cell: { width: 64, textAlign: "right" },
	/** A column's head sits on the rows' line, not the group's own margins. */
	head: { marginTop: 0, marginBottom: 0 },
});
