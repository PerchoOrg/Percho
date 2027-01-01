/**
 * The seven sections of a community's Explore page (phase1540): Price,
 * Homes, Community, Schools, Convenience, Getting around, Crime — a card
 * each, one under another, under the page's Facts.
 *
 * They stand where the page had a grid of small tiles that each opened a
 * sheet (phase1083). Owner, 2026-12-30: a section is a card like Facts
 * (「一种小卡片的感觉」), it tells one thing, and a buyer who taps nothing has
 * still been shown it (「buyer 不会去点每一个数字」); it has a picture of its
 * own — a line, a ring, a photograph, a route — because a page of figures in
 * rows read as 「平」. The forms are the ones he took on
 * `/demos/explore-content-v6`. What each says is `lib/community/sections.ts`;
 * this only draws it.
 */
import type { CommunityProfile } from "@percho/shared/community-profile";
import type { PriceTrend as PriceTrendData } from "@percho/shared/price-trend";
import type { TourSegment } from "@percho/shared/tour-buckets";
import { type ReactNode, useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import type { CommunityPhotoDTO } from "../../lib/community/detail-dto";
import {
	type CityCrime,
	type CommunityView,
	type ConvenienceView,
	type CrimeView,
	type HomesView,
	type PriceView,
	type RouteView,
	type SchoolsView,
	type SectionIcon,
	communitySection,
	convenienceSection,
	crimeSection,
	homesSection,
	priceSection,
	routeSection,
	schoolsSection,
	smoothPath,
	sparkPoints,
	trendSource,
} from "../../lib/community/sections";
import { colors, explore, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";
import { TimedImage } from "../TimedImage";
import { Ring } from "../charts/Marks";
import { parts } from "./ExploreParts";
import { PaymentCalculator } from "./PaymentCalculator";
import { PriceTrend } from "./PriceTrend";
import { SectionGlyph } from "./SectionGlyph";

/** A card's own side padding; a photo strip runs out over it to the card's edge. */
export const PAD = 14;

export function Card({
	icon,
	title,
	corner,
	onCorner,
	children,
}: {
	icon: SectionIcon;
	title: string;
	/** What the figures are of, at the head's right: "among Georgia public schools". */
	corner?: string | undefined;
	/** The corner is a link: a city's "All 42 schools ›" (phase1551). */
	onCorner?: (() => void) | undefined;
	children: ReactNode;
}) {
	return (
		<View style={styles.card}>
			<View style={styles.head}>
				<View style={styles.badge}>
					<SectionGlyph name={icon} />
				</View>
				<Text style={styles.title}>{title}</Text>
				{!!corner && !onCorner && (
					<Text style={styles.corner} numberOfLines={1}>
						{corner}
					</Text>
				)}
				{!!corner && onCorner && (
					<Pressable
						style={styles.cornerLink}
						onPress={onCorner}
						accessibilityRole="button"
						hitSlop={10}
					>
						<Text style={styles.cornerLinkText} numberOfLines={1}>
							{corner} ›
						</Text>
					</Pressable>
				)}
			</View>
			{children}
		</View>
	);
}

/** Photographs in a row that scrolls sideways, out to the card's edges. */
export function Strip({ children }: { children: ReactNode }) {
	return (
		<ScrollView
			horizontal
			showsHorizontalScrollIndicator={false}
			style={styles.strip}
			contentContainerStyle={styles.stripRow}
		>
			{children}
		</ScrollView>
	);
}

// ─── a small line ───────────────────────────────────────────────────────────

const SPARK_W = 92;
const SPARK_H = 34;

export function Spark({ values }: { values: readonly number[] }) {
	const line = smoothPath(sparkPoints(values, SPARK_W, SPARK_H - 4));
	return (
		<Svg width={SPARK_W} height={SPARK_H}>
			<Path
				d={`${line}L${SPARK_W},${SPARK_H}L0,${SPARK_H}Z`}
				fill={explore.costBar4}
			/>
			<Path
				d={line}
				fill="none"
				stroke={colors.accent}
				strokeWidth={2}
				strokeLinecap="round"
			/>
		</Svg>
	);
}

// ─── price ──────────────────────────────────────────────────────────────────

/** Price, on a community's page, a city's and a metro area's alike (phase1596). */
export function PriceSection({ view }: { view: PriceView }) {
	const { trend, calc } = view;
	return (
		<Card icon="tag" title="Price">
			<Text style={styles.amount}>{view.amount}</Text>
			<Text style={styles.line}>{view.line}</Text>
			{trend && <PriceTrend trend={trend} />}
			{calc && (
				<PaymentCalculator
					calc={calc}
					source={trend ? trendSource(trend) : undefined}
				/>
			)}
		</Card>
	);
}

// ─── homes ──────────────────────────────────────────────────────────────────

export function Chips({ chips }: { chips: readonly string[] }) {
	if (chips.length === 0) return null;
	return (
		<View style={styles.chips}>
			{chips.map((c) => (
				<View key={c} style={styles.chip}>
					<Text style={styles.chipText}>{c}</Text>
				</View>
			))}
		</View>
	);
}

function HomesSection({
	view,
	salesOf,
}: {
	view: HomesView;
	/** The larger place the figures are of, where the community has none of its own. */
	salesOf?: string | undefined;
}) {
	return (
		<Card
			icon="home"
			title="Homes"
			corner={salesOf ? `across ${salesOf}` : undefined}
		>
			{view.stats.length > 0 && (
				<View style={styles.stats}>
					{view.stats.map((s, i) => (
						<View key={s.label} style={[styles.stat, i > 0 && styles.statNext]}>
							<SectionGlyph name={s.icon} size={18} />
							<View style={styles.statFigure}>
								<Text style={styles.statValue}>{s.figure}</Text>
								{!!s.unit && <Text style={styles.statUnit}>{s.unit}</Text>}
							</View>
							<Text style={styles.statLabel} numberOfLines={1}>
								{s.label}
							</Text>
						</View>
					))}
				</View>
			)}
			<Chips chips={view.chips} />
		</Card>
	);
}

// ─── community ──────────────────────────────────────────────────────────────

function CommunitySection({ view }: { view: CommunityView }) {
	return (
		<Card icon="users" title="Community" corner={view.dues}>
			{view.photos.length > 0 && (
				<Strip>
					{view.photos.map((p) => (
						<View key={p.label} style={styles.photo}>
							<TimedImage source={{ uri: p.url }} style={styles.photoImage} />
							<Text style={styles.photoName} numberOfLines={1}>
								{p.label}
							</Text>
						</View>
					))}
				</Strip>
			)}
			{!!view.line && <Text style={styles.under}>{view.line}</Text>}
			<Chips chips={view.chips} />
		</Card>
	);
}

// ─── schools ────────────────────────────────────────────────────────────────

function SchoolsSection({ view }: { view: SchoolsView }) {
	return (
		<Card
			icon="school"
			title="Schools"
			corner={`among ${view.state} public schools`}
		>
			<View style={styles.rings}>
				{view.schools.map((s, i) => (
					<View key={s.level} style={styles.ringCell}>
						<Ring size={74} pct={s.fill} index={i}>
							<Text style={parts.ringTop}>Top</Text>
							<Text style={[parts.ringValue, styles.ringShare]}>{s.share}</Text>
						</Ring>
						<Text style={styles.schoolName} numberOfLines={1}>
							{s.name}
						</Text>
						<Text style={styles.schoolNote}>{s.level}</Text>
						<Text style={styles.schoolNote}>{s.rank}</Text>
					</View>
				))}
			</View>
		</Card>
	);
}

// ─── convenience ────────────────────────────────────────────────────────────

function ConvenienceSection({ view }: { view: ConvenienceView }) {
	return (
		<Card icon="pin" title="Convenience" corner={view.from}>
			{view.places.length > 0 && (
				<Strip>
					{view.places.map((p) => (
						<View key={p.name} style={styles.photo}>
							<TimedImage source={{ uri: p.url }} style={styles.photoImage} />
							<View style={styles.miles}>
								<Text style={styles.milesText}>{p.miles} mi</Text>
							</View>
							<Text style={styles.photoName} numberOfLines={2}>
								{p.name}
							</Text>
							{!!p.kind && <Text style={styles.photoKind}>{p.kind}</Text>}
						</View>
					))}
				</Strip>
			)}
			{!!view.line && <Text style={styles.under}>{view.line}</Text>}
		</Card>
	);
}

// ─── getting around ─────────────────────────────────────────────────────────

function RouteSection({ view }: { view: RouteView }) {
	const half = `${50 / view.stops.length}%` as const;
	return (
		<Card icon="car" title="Getting around" corner="by car on a weekday">
			<View style={styles.route}>
				{view.stops.length > 1 && (
					<View style={[styles.road, { left: half, right: half }]} />
				)}
				{view.stops.map((s) => (
					<View key={s.name} style={styles.stop}>
						<View style={styles.stopMark}>
							<SectionGlyph name={s.icon} />
						</View>
						<View style={styles.stopFigure}>
							<Text style={styles.stopMinutes}>{s.minutes}</Text>
							<Text style={styles.stopUnit}>min</Text>
						</View>
						<Text style={styles.stopName} numberOfLines={1}>
							{s.name}
						</Text>
						{s.rush !== undefined && (
							<Text style={styles.stopRush} numberOfLines={1}>
								{s.rush} rush
							</Text>
						)}
					</View>
				))}
			</View>
		</Card>
	);
}

// ─── crime ──────────────────────────────────────────────────────────────────

export function CrimeSection({ view }: { view: CrimeView }) {
	return (
		<Card icon="report" title="Crime" corner={view.scope}>
			<Text style={styles.measure}>Violent crimes per 100,000 people</Text>
			{view.rows.map((r) => (
				<View key={r.who} style={styles.crimeRow}>
					<Text
						style={[styles.crimeWho, r.own && styles.crimeOwn]}
						numberOfLines={1}
					>
						{r.who}
					</Text>
					<View style={styles.crimeTrack}>
						<View
							style={[
								styles.crimeBar,
								{ width: `${Math.round(r.share * 100)}%` },
								r.own && styles.crimeBarOwn,
							]}
						/>
					</View>
					<Text style={[styles.crimeRate, r.own && styles.crimeOwn]}>
						{r.rate.toLocaleString("en-US")}
					</Text>
				</View>
			))}
			<Text style={styles.source}>{view.note}</Text>
		</Card>
	);
}

// ─── the seven ──────────────────────────────────────────────────────────────

export function ExploreSections({
	profile,
	place,
	photos,
	segments,
	crime,
	priceTrend,
}: {
	profile: CommunityProfile;
	place: { name: string; city: string };
	/** The film's stills: the community's own places and the places around it. */
	photos: readonly CommunityPhotoDTO[] | undefined;
	segments: readonly TourSegment[] | undefined;
	/** What the police who serve it reported, where they report one. */
	crime: CityCrime | undefined;
	/** What homes have cost month by month; absent on an older API. */
	priceTrend: PriceTrendData | undefined;
}) {
	const { name, city } = place;
	const price = useMemo(
		() => priceSection(profile, priceTrend),
		[profile, priceTrend],
	);
	const homes = useMemo(() => homesSection(profile.homeFacts), [profile]);
	const community = useMemo(
		() => communitySection(profile, photos, name),
		[profile, photos, name],
	);
	const schools = useMemo(() => schoolsSection(profile.ranks), [profile]);
	const convenience = useMemo(
		() => convenienceSection(profile, photos, segments, name),
		[profile, photos, segments, name],
	);
	const route = useMemo(() => routeSection(profile), [profile]);
	const reported = useMemo(
		() => crimeSection(crime, city, name),
		[crime, city, name],
	);
	return (
		<View style={styles.sections}>
			{price && <PriceSection view={price} />}
			{homes && <HomesSection view={homes} salesOf={profile.salesOf} />}
			{community && <CommunitySection view={community} />}
			{schools && <SchoolsSection view={schools} />}
			{convenience && <ConvenienceSection view={convenience} />}
			{route && <RouteSection view={route} />}
			{reported && <CrimeSection view={reported} />}
		</View>
	);
}

const PHOTO = 86;

/** The cards' own sheet, for a city's and a metro area's sections too (phase1551). */
export const sectionStyles = StyleSheet.create({
	sections: { marginTop: 12, gap: 10 },
	// The Facts block's own card, so the page is one run of them.
	card: {
		backgroundColor: colors.surface,
		borderRadius: radii.card - 8,
		borderWidth: 1,
		borderColor: colors.border,
		paddingHorizontal: PAD,
		paddingBottom: 13,
		overflow: "hidden",
	},
	head: {
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		paddingTop: 11,
		paddingBottom: 8,
	},
	badge: {
		width: 26,
		height: 26,
		borderRadius: 13,
		backgroundColor: explore.posBg,
		alignItems: "center",
		justifyContent: "center",
	},
	title: { ...textStyles.sectionHead, fontSize: 17, color: colors.ink },
	corner: {
		...textStyles.note,
		fontSize: 12.5,
		color: colors.ink3,
		flex: 1,
		textAlign: "right",
	},
	cornerLink: { flex: 1, alignItems: "flex-end" },
	cornerLinkText: {
		...textStyles.note,
		fontSize: 13,
		fontWeight: "600",
		color: colors.accent,
	},

	amount: {
		...textStyles.footnote,
		fontSize: 24,
		lineHeight: 30,
		fontWeight: "800",
		letterSpacing: -0.2,
		color: colors.ink,
		fontVariant: ["tabular-nums"],
	},
	line: {
		...textStyles.footnote,
		fontSize: 13.5,
		lineHeight: 18,
		color: colors.ink2,
		marginTop: 3,
	},
	under: {
		...textStyles.footnote,
		fontSize: 13.5,
		lineHeight: 18,
		color: colors.ink2,
		marginTop: 9,
	},
	trend: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		backgroundColor: colors.surface2,
		borderRadius: 12,
		paddingHorizontal: 12,
		paddingVertical: 9,
		marginTop: 11,
	},
	trendWords: { flex: 1, minWidth: 0 },
	trendTop: { flexDirection: "row", alignItems: "baseline", gap: 5 },
	trendChange: {
		...textStyles.footnote,
		fontSize: 16,
		fontWeight: "800",
		color: colors.accent,
	},
	trendSince: { ...textStyles.footnote, fontSize: 13, color: colors.ink2 },
	trendBasis: { ...textStyles.note, color: colors.ink2, marginTop: 1 },

	stats: { flexDirection: "row", marginTop: 2 },
	// A cell is as wide as what it says, and the rest of the row is shared out:
	// in equal thirds 「1,300 平方尺」 ran into the cell beside it.
	stat: { flexGrow: 1, flexShrink: 1, paddingRight: 8 },
	statNext: {
		paddingLeft: 9,
		borderLeftWidth: StyleSheet.hairlineWidth,
		borderLeftColor: colors.border,
	},
	statFigure: {
		flexDirection: "row",
		flexWrap: "wrap",
		alignItems: "baseline",
		columnGap: 3,
		marginTop: 5,
	},
	statValue: {
		...textStyles.footnote,
		fontSize: 20,
		lineHeight: 26,
		fontWeight: "800",
		letterSpacing: -0.2,
		color: colors.ink,
		fontVariant: ["tabular-nums"],
	},
	statUnit: {
		...textStyles.footnote,
		fontSize: 12.5,
		fontWeight: "600",
		color: colors.ink,
	},
	statLabel: { ...textStyles.note, fontSize: 12.5, color: colors.ink2 },
	chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
	chip: {
		backgroundColor: colors.surface2,
		borderRadius: radii.pill,
		paddingHorizontal: 10,
		paddingVertical: 4,
	},
	chipText: {
		...textStyles.footnote,
		fontSize: 13,
		lineHeight: 18,
		color: colors.ink,
	},

	strip: { marginHorizontal: -PAD, marginTop: 2 },
	stripRow: { paddingHorizontal: PAD, gap: 8 },
	photo: { width: PHOTO },
	photoImage: {
		width: PHOTO,
		height: PHOTO,
		borderRadius: 12,
		backgroundColor: colors.surface2,
		marginBottom: 4,
	},
	photoName: {
		...textStyles.note,
		fontSize: 12.5,
		lineHeight: 17,
		color: colors.ink,
	},
	photoKind: {
		...textStyles.note,
		fontSize: 11.5,
		lineHeight: 15,
		color: colors.ink3,
	},
	miles: {
		position: "absolute",
		left: 5,
		top: 5,
		borderRadius: 8,
		paddingHorizontal: 6,
		backgroundColor: colors.glass,
	},
	milesText: {
		...textStyles.note,
		fontSize: 10.5,
		lineHeight: 15,
		fontWeight: "700",
		color: colors.accent,
	},

	rings: { flexDirection: "row" },
	ringCell: { flex: 1, minWidth: 0, alignItems: "center" },
	ringShare: { fontSize: 17, fontWeight: "800", color: colors.accent },
	schoolName: {
		...textStyles.footnote,
		fontSize: 13.5,
		lineHeight: 17,
		fontWeight: "600",
		color: colors.ink,
		marginTop: 5,
	},
	schoolNote: {
		...textStyles.note,
		lineHeight: 16,
		color: colors.ink3,
		textAlign: "center",
	},

	route: { flexDirection: "row", marginTop: 4 },
	road: {
		position: "absolute",
		top: 15,
		height: 3,
		borderRadius: 2,
		backgroundColor: explore.costBar3,
	},
	stop: { flex: 1, minWidth: 0, alignItems: "center" },
	stopMark: {
		width: 32,
		height: 32,
		borderRadius: 16,
		borderWidth: 2,
		borderColor: colors.accent,
		backgroundColor: colors.surface,
		alignItems: "center",
		justifyContent: "center",
		marginBottom: 6,
	},
	stopFigure: { flexDirection: "row", alignItems: "baseline", gap: 2 },
	stopMinutes: {
		...textStyles.footnote,
		fontSize: 15.5,
		lineHeight: 19,
		fontWeight: "800",
		color: colors.ink,
		fontVariant: ["tabular-nums"],
	},
	stopUnit: {
		...textStyles.note,
		fontSize: 11.5,
		fontWeight: "600",
		color: colors.ink,
	},
	stopName: { ...textStyles.note, lineHeight: 16, color: colors.ink },
	stopRush: {
		...textStyles.note,
		fontSize: 11.5,
		lineHeight: 15,
		color: colors.ink3,
	},

	measure: {
		...textStyles.note,
		fontSize: 12.5,
		color: colors.ink3,
		marginBottom: 3,
	},
	crimeRow: { flexDirection: "row", alignItems: "center", gap: 8, height: 21 },
	// "Habersham County", the longest a force's name comes to.
	crimeWho: {
		...textStyles.footnote,
		fontSize: 13,
		color: colors.ink2,
		width: 122,
	},
	crimeOwn: { color: colors.ink },
	crimeTrack: {
		flex: 1,
		height: 6,
		borderRadius: 3,
		backgroundColor: colors.surface2,
		overflow: "hidden",
	},
	crimeBar: { height: 6, borderRadius: 3, backgroundColor: colors.seriesMuted },
	crimeBarOwn: { backgroundColor: colors.ink },
	crimeRate: {
		...textStyles.footnote,
		fontSize: 13,
		fontWeight: "600",
		color: colors.ink2,
		width: 38,
		textAlign: "right",
		fontVariant: ["tabular-nums"],
	},
	source: { ...textStyles.note, color: colors.ink3, marginTop: 7 },
});

const styles = sectionStyles;
