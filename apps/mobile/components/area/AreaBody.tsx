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
 *     …
 *
 *     Sources ›                         who says the figures
 *
 * Nothing here is drawn for the area alone: the block is `FactsBlock`, the
 * tiles `Tile` in the city's grid, a sheet is set in the community sheets'
 * own blocks and rows (`sheetParts`) and ends in the facts of its topic as
 * the Facts sheet lists them (`FactsLists`). Which tiles there are and what
 * each sheet holds is `areaTiles`. Until this it was a design of its own
 * (phase1461): a row of four figures, a line of sources mid-page, the parts
 * as a list with chips, and a Facts block a group.
 *
 * No Tools (`Resources`), no reviews and no "Something wrong on this page?":
 * an area has no links on file, and no endpoint takes a review or a report
 * of one.
 */
import type { AreaDetailDTO } from "@percho/shared/area";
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
import { openPlace } from "../../lib/place/open-card";
import { colors } from "../../theme/tokens";
import { BottomSheet } from "../BottomSheet";
import { Text } from "../Text";
import { CreditsFoot } from "../community/CreditsFoot";
import { GAP, PAGE_PAD, Tile, parts } from "../community/ExploreParts";
import { sheetParts } from "../community/ExploreSheets";
import { FactsBlock, FactsLists } from "../community/Facts";

/** What a tile's sheet holds, top to bottom: the parts, the figures, the topic's facts. */
function AreaSheet({
	tile,
	onCity,
}: { tile: AreaTile; onCity: (slug: string) => void }) {
	const { figures, facts } = tile.sheet;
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
			<FactsLists facts={facts} />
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
			    city's page; its groups are the tiles' sheets. */}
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

			{/* The film's photo credits are on the film; the DTO carries none. */}
			{!!sources && <CreditsFoot sources={sources} google={[]} />}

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
});
