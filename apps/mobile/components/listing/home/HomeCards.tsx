/**
 * The home page's cards (phase543) — the community page's own tile: a white
 * panel with a hairline, a sentence-case head, and rows of a grey word and
 * its finding. What each one says is worked out in `lib/listing/home.ts` from
 * the FMLS feed's facts; a card with nothing to say is not drawn.
 *
 * Owner, 2026-12-02, with Zillow and Redfin beside the old page: 「详情页房子的
 * 信息也太少了」. The words on these cards are the listing's own — FMLS's
 * lookup values and the agent's remarks, unedited.
 */
import { useEffect, useState } from "react";
import {
	Image,
	Linking,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { communityDetailUrl } from "../../../lib/api/base";
import type { CommunityDetailDTO } from "../../../lib/community/detail-dto";
import type {
	HistoryRow,
	HomeRow,
	LayoutRow,
	SchoolRow,
} from "../../../lib/listing/home";
import { formatUsd } from "../../../lib/listing/monthly";
import { openLink } from "../../../lib/open-link";
import { colors, radii } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";
import { BottomSheet } from "../../BottomSheet";

/** A card shows this many rows; the rest are behind its ›. */
const ROWS_SHOWN = 5;
/** The remarks show this many lines until "Read more". */
const REMARK_LINES = 5;

export function HomeCard({
	title,
	onPress,
	children,
}: {
	title: string;
	/** Present: the card is pressable and wears a ›. */
	onPress?: () => void;
	children: React.ReactNode;
}) {
	const head = (
		<View style={styles.head}>
			<View style={styles.mark} />
			<Text style={styles.title}>{title}</Text>
			{onPress && <Text style={styles.chevron}>›</Text>}
		</View>
	);
	if (!onPress) {
		return (
			<View style={styles.card}>
				{head}
				{children}
			</View>
		);
	}
	return (
		<Pressable
			onPress={onPress}
			accessibilityRole="button"
			accessibilityLabel={`${title} — more`}
			style={({ pressed }) => [styles.card, pressed && styles.pressed]}
		>
			{head}
			{children}
		</Pressable>
	);
}

function Rows({ rows }: { rows: readonly HomeRow[] }) {
	return (
		<View>
			{rows.map((row) => (
				<View key={row.label} style={styles.row}>
					<Text style={styles.rowLabel}>{row.label}</Text>
					<Text style={styles.rowValue}>{row.value}</Text>
				</View>
			))}
		</View>
	);
}

/** A card of rows: the first few on the page, all of them in a sheet. */
export function RowsCard({
	title,
	rows,
}: {
	title: string;
	rows: readonly HomeRow[];
}) {
	const [open, setOpen] = useState(false);
	if (rows.length === 0) return null;
	const more = rows.length > ROWS_SHOWN;
	return (
		<>
			<HomeCard
				title={title}
				{...(more ? { onPress: () => setOpen(true) } : {})}
			>
				<Rows rows={rows.slice(0, ROWS_SHOWN)} />
			</HomeCard>
			{open && (
				<BottomSheet visible detent="large" onClose={() => setOpen(false)}>
					<ScrollView contentContainerStyle={styles.sheet}>
						<Text style={styles.sheetTitle}>{title}</Text>
						<Rows rows={rows} />
					</ScrollView>
				</BottomSheet>
			)}
		</>
	);
}

/** The agent's remarks, as written. */
export function AboutCard({ paragraphs }: { paragraphs: readonly string[] }) {
	const [all, setAll] = useState(false);
	const text = paragraphs.join("\n\n").trim();
	if (!text) return null;
	return (
		<HomeCard title="About this home">
			<Text
				style={styles.prose}
				{...(all ? {} : { numberOfLines: REMARK_LINES })}
			>
				{text}
			</Text>
			{!all && (
				<Pressable onPress={() => setAll(true)} hitSlop={8}>
					<Text style={styles.link}>Read more</Text>
				</Pressable>
			)}
		</HomeCard>
	);
}

/** Each floor as a bar, top floor first; the main floor is the dark one. */
export function LayoutCard({
	rows,
	areaLine,
}: {
	rows: readonly LayoutRow[];
	areaLine?: string;
}) {
	if (rows.length === 0) return null;
	return (
		<HomeCard title="Layout">
			{rows.map((row) => (
				<View
					key={row.level}
					style={[
						styles.floor,
						row.level === "main" && styles.floorMain,
						row.level === "lower" && styles.floorLower,
					]}
				>
					<Text
						style={[styles.floorLabel, row.level === "main" && styles.onDark]}
					>
						{row.label}
					</Text>
					<Text
						style={[
							styles.floorValue,
							row.level === "main" && styles.onDarkStrong,
						]}
						numberOfLines={1}
					>
						{row.value}
					</Text>
				</View>
			))}
			{!!areaLine && <Text style={styles.note}>{areaLine}</Text>}
		</HomeCard>
	);
}

export function SchoolsCard({ rows }: { rows: readonly SchoolRow[] }) {
	if (rows.length === 0) return null;
	return (
		<HomeCard title="Schools">
			{rows.map((row) => (
				<View key={row.level} style={styles.row}>
					<Text style={styles.rowLabel}>{row.level}</Text>
					<View style={styles.rowStack}>
						<Text style={styles.rowValue}>{row.name}</Text>
						{!!row.note && <Text style={styles.rowAside}>{row.note}</Text>}
					</View>
				</View>
			))}
			<Text style={styles.note}>
				Schools as named on the listing. Confirm with the district before you
				rely on them.
			</Text>
		</HomeCard>
	);
}

/** The community a home sits in — the home's payload carries only its id. */
export function useCommunity(
	communityId: string | undefined,
): CommunityDetailDTO | null {
	const [community, setCommunity] = useState<CommunityDetailDTO | null>(null);
	useEffect(() => {
		if (!communityId) return;
		let live = true;
		fetch(communityDetailUrl(communityId))
			.then((res) => (res.ok ? res.json() : null))
			.then((data: CommunityDetailDTO | null) => {
				if (live && data?.slug) setCommunity(data);
			})
			.catch(() => {});
		return () => {
			live = false;
		};
	}, [communityId]);
	return community;
}

/**
 * The home's community: its picture, its name, the figures its own page
 * leads with, and what the listing says the neighbourhood has. Opens the
 * community's page.
 */
export function LivingInCard({
	community,
	features,
	units,
	onOpen,
}: {
	community: CommunityDetailDTO | null;
	features?: readonly string[];
	units?: number;
	onOpen: (slug: string) => void;
}) {
	if (!community) return null;
	const where = [
		community.city,
		units ? `${units.toLocaleString("en-US")} homes` : null,
	]
		.filter(Boolean)
		.join(" · ");
	return (
		<HomeCard
			title={`Living in ${community.name}`}
			onPress={() => onOpen(community.slug)}
		>
			<View style={styles.community}>
				{!!community.heroUrl && (
					<Image
						source={{ uri: community.heroUrl }}
						style={styles.communityThumb}
						resizeMode="cover"
					/>
				)}
				<View style={styles.communityText}>
					<Text style={styles.communityName} numberOfLines={1}>
						{community.name}
					</Text>
					{!!where && <Text style={styles.rowAside}>{where}</Text>}
					<View style={styles.figures}>
						{community.stats.slice(0, 3).map((stat) => (
							<View key={stat.label} style={styles.figure}>
								<Text style={styles.figureValue} numberOfLines={1}>
									{stat.value}
								</Text>
								<Text style={styles.figureLabel} numberOfLines={1}>
									{stat.label}
								</Text>
							</View>
						))}
					</View>
				</View>
			</View>
			{!!features?.length && (
				<View style={styles.chips}>
					{features.slice(0, 8).map((feature) => (
						<View key={feature} style={styles.chip}>
							<Text style={styles.chipText}>{feature}</Text>
						</View>
					))}
				</View>
			)}
		</HomeCard>
	);
}

export function HistoryCard({
	rows,
	footLine,
}: {
	rows: readonly HistoryRow[];
	footLine?: string;
}) {
	if (rows.length === 0) return null;
	return (
		<HomeCard title="Price history">
			{rows.map((row) => (
				<View key={row.what} style={styles.event}>
					<View style={styles.eventDot} />
					<Text style={styles.eventText}>
						<Text style={styles.eventPrice}>{formatUsd(row.priceUsd)}</Text>
						{` · ${row.what}${row.on ? ` · ${row.on}` : ""}`}
					</Text>
				</View>
			))}
			{!!footLine && <Text style={styles.note}>{footLine}</Text>}
		</HomeCard>
	);
}

/** Who has the listing, and how to reach them. FMLS's disclosure promises the brokerage is named here. */
export function ListedByCard({
	agent,
	office,
	agentPhone,
	officePhone,
	tourUrl,
}: {
	agent?: string;
	office?: string;
	agentPhone?: string;
	officePhone?: string;
	tourUrl?: string;
}) {
	if (!agent && !office) return null;
	const call = (phone: string) => () => {
		void Linking.openURL(`tel:${phone.replace(/[^0-9+]/g, "")}`).catch(
			() => {},
		);
	};
	return (
		<HomeCard title="Listed by">
			{!!agent && (
				<View style={styles.row}>
					<Text style={styles.rowLabel}>Agent</Text>
					<View style={styles.rowStack}>
						<Text style={styles.rowValue}>{agent}</Text>
						{!!agentPhone && (
							<Text style={styles.phone} onPress={call(agentPhone)}>
								{agentPhone}
							</Text>
						)}
					</View>
				</View>
			)}
			{!!office && (
				<View style={styles.row}>
					<Text style={styles.rowLabel}>Brokerage</Text>
					<View style={styles.rowStack}>
						<Text style={styles.rowValue}>{office}</Text>
						{!!officePhone && (
							<Text style={styles.phone} onPress={call(officePhone)}>
								{officePhone}
							</Text>
						)}
					</View>
				</View>
			)}
			{!!tourUrl && (
				<Pressable onPress={() => void openLink(tourUrl)} hitSlop={8}>
					<Text style={styles.link}>Agent's virtual tour ↗</Text>
				</Pressable>
			)}
		</HomeCard>
	);
}

/** The highlights under the price — the feed card's own three. */
export function Chips({ items }: { items: readonly string[] }) {
	if (items.length === 0) return null;
	return (
		<View style={styles.chips}>
			{items.map((item) => (
				<View key={item} style={styles.chip}>
					<Text style={styles.chipText}>{item}</Text>
				</View>
			))}
		</View>
	);
}

const styles = StyleSheet.create({
	/**
	 * White on the page's grey (phase546; owner: 「explore页面里板块不明显 每个板块
	 * 的title和内容也不分明」) — white cards with a hairline on a white page were
	 * one sheet. The head is ruled off from what it heads, with the app's green
	 * beside its name.
	 */
	card: {
		marginHorizontal: 12,
		marginTop: 12,
		paddingHorizontal: 16,
		paddingBottom: 15,
		borderRadius: radii.tile + 4,
		backgroundColor: colors.surface,
	},
	pressed: { opacity: 0.7 },
	head: {
		flexDirection: "row",
		alignItems: "center",
		gap: 9,
		minHeight: 50,
		marginBottom: 10,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
	},
	mark: {
		width: 4,
		height: 18,
		borderRadius: 2,
		backgroundColor: colors.accent,
	},
	title: { ...textStyles.sectionHead, flex: 1, color: colors.ink },
	chevron: { fontSize: 22, lineHeight: 22, color: colors.ink3 },
	row: {
		flexDirection: "row",
		alignItems: "flex-start",
		gap: 12,
		paddingVertical: 5,
	},
	rowLabel: { ...textStyles.footnote, width: 104, color: colors.ink2 },
	rowValue: {
		...textStyles.footnote,
		fontSize: 16,
		fontWeight: "500",
		flex: 1,
		color: colors.ink,
	},
	rowStack: { flex: 1, minWidth: 0, gap: 2 },
	rowAside: { ...textStyles.footnote, fontSize: 14, color: colors.ink2 },
	phone: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.accent,
	},
	prose: {
		...textStyles.footnote,
		fontSize: 16,
		lineHeight: 23,
		color: colors.ink,
	},
	link: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.accent,
		marginTop: 8,
	},
	note: { ...textStyles.note, fontSize: 13, color: colors.ink2, marginTop: 9 },
	sheet: { paddingHorizontal: 20, paddingBottom: 40, gap: 6 },
	sheetTitle: { ...textStyles.sectionHead, color: colors.ink },
	floor: {
		minHeight: 42,
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		gap: 12,
		paddingHorizontal: 13,
		marginTop: 4,
		borderRadius: 10,
		backgroundColor: colors.surface2,
	},
	floorMain: { backgroundColor: colors.accent },
	floorLower: { backgroundColor: colors.border },
	floorLabel: { ...textStyles.footnote, color: colors.ink2 },
	floorValue: {
		...textStyles.footnote,
		flexShrink: 1,
		fontWeight: "700",
		color: colors.ink,
	},
	onDark: { color: "rgba(255,255,255,0.8)" },
	onDarkStrong: { color: "#FFFFFF" },
	community: { flexDirection: "row", alignItems: "center", gap: 13 },
	communityThumb: {
		width: 86,
		height: 112,
		borderRadius: 12,
		backgroundColor: colors.surface2,
	},
	communityText: { flex: 1, minWidth: 0, gap: 2 },
	communityName: { ...textStyles.headline, fontSize: 19, color: colors.ink },
	figures: { flexDirection: "row", gap: 12, marginTop: 8 },
	figure: { flex: 1, minWidth: 0 },
	figureValue: {
		...textStyles.title2,
		fontSize: 19,
		fontWeight: "800",
		color: colors.ink,
	},
	figureLabel: { ...textStyles.note, color: colors.ink2 },
	chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 11 },
	chip: {
		minHeight: 28,
		paddingHorizontal: 11,
		borderRadius: 14,
		justifyContent: "center",
		borderWidth: 1,
		borderColor: colors.accent,
		backgroundColor: colors.surface,
	},
	chipText: {
		...textStyles.note,
		fontSize: 13,
		fontWeight: "600",
		color: colors.accent,
	},
	event: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		paddingVertical: 5,
	},
	eventDot: {
		width: 7,
		height: 7,
		borderRadius: 4,
		backgroundColor: colors.accent,
	},
	eventText: { ...textStyles.footnote, flex: 1, color: colors.ink2 },
	eventPrice: { fontWeight: "600", color: colors.ink },
});
