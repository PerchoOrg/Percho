/**
 * The homes on the page that sends new ones to a client (phase1672; owner,
 * 2027-01-01: 「这个页面再设计设计」, then 「做」 on `/demos/new-homes-v1`).
 *
 * `LoneHome`: the only new one is the page — its photographs across it, moved
 * by hand, and what it is. `HomeTick`: one of several, a row. Both open the
 * home; the row's circle ticks it, as wherever an agent chooses (phase1676,
 * `lib/agent/look.ts`; for a day the photograph opened and the rest ticked).
 *
 * Every home has its brokerage and FMLS number beside it, as the IDX rules ask.
 */
import { router } from "expo-router";
import { useState } from "react";
import {
	FlatList,
	Image,
	Pressable,
	StyleSheet,
	Text,
	View,
} from "react-native";
import type { NewHome } from "../../../lib/agent/api";
import { ago, dollars, homeSpecs } from "../../../lib/agent/picks";
import { colors, explore, radii, redline } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";
import { homeWords } from "../../messages/HomeCard";
import { StatusTag } from "../StatusTag";
import { TickButton } from "./flow-ui";

type Verdict = "like" | "pass" | null;

const ASPECT = 3 / 2;

const openHome = (id: string) =>
	router.push({ pathname: "/listing/[id]", params: { id } });

/** The listing brokerage and the FMLS number, which stays beside its "FMLS". */
function Credit({ home }: { home: NewHome }) {
	const { courtesy } = homeWords({ ...home, community: null });
	if (!courtesy) return null;
	return (
		<Text style={styles.credit}>
			{courtesy.replace("FMLS #", "FMLS\u00a0#")}
		</Text>
	);
}

export function LoneHome({
	home,
	width,
	community,
	verdict,
	who,
}: {
	home: NewHome;
	width: number;
	community: string | null;
	/** What the client said of the community. */
	verdict: Verdict;
	who: string;
}) {
	const [at, setAt] = useState(0);
	const height = Math.round(width / ASPECT);
	const photos = home.photos?.length
		? home.photos
		: home.photo
			? [home.photo]
			: [];
	return (
		<>
			{photos.length > 0 ? (
				<View style={[styles.hero, { width, height }]}>
					<FlatList
						data={photos}
						keyExtractor={(url) => url}
						horizontal
						pagingEnabled
						showsHorizontalScrollIndicator={false}
						onMomentumScrollEnd={(e) =>
							setAt(Math.round(e.nativeEvent.contentOffset.x / width))
						}
						getItemLayout={(_, i) => ({
							length: width,
							offset: width * i,
							index: i,
						})}
						initialNumToRender={2}
						windowSize={3}
						renderItem={({ item, index }) => (
							<Pressable
								onPress={() => openHome(home.id)}
								accessibilityRole="imagebutton"
								accessibilityLabel={`Photo ${index + 1} of ${photos.length}. See the home`}
							>
								<Image
									resizeMethod="resize"
									source={{ uri: item }}
									style={{ width, height }}
								/>
							</Pressable>
						)}
					/>
					{photos.length > 1 ? (
						<View style={[styles.chip, styles.at]} pointerEvents="none">
							<Text
								style={styles.chipTxt}
							>{`${at + 1} / ${photos.length}`}</Text>
						</View>
					) : null}
				</View>
			) : null}
			<Pressable onPress={() => openHome(home.id)} accessibilityRole="button">
				<View style={styles.priceLine}>
					<View style={styles.marked}>
						<Text style={styles.bigPrice}>{dollars(home.price)}</Text>
						<StatusTag status={home.status} />
					</View>
					<Text style={styles.line}>Listed {ago(home.listedAt)}</Text>
				</View>
				<Text style={styles.specs}>{homeSpecs(home)}</Text>
				<Text style={styles.address}>
					{[home.address, community].filter(Boolean).join(", ")}
				</Text>
			</Pressable>
			{verdict ? (
				<Text style={styles.said}>
					{verdict === "like" ? (
						<>
							<Text style={styles.heart}>♥ </Text>
							{who} liked {community}
						</>
					) : (
						`${who} passed on ${community}`
					)}
				</Text>
			) : null}
			<Credit home={home} />
		</>
	);
}

/** A community's name over its new homes, and what the client said of it. */
export function NewHomesHead({
	name,
	verdict,
	who,
}: {
	name: string;
	verdict: Verdict;
	who: string;
}) {
	return (
		<View style={styles.head}>
			<Text style={styles.headName} numberOfLines={1}>
				{name}
			</Text>
			{verdict ? (
				<Text style={styles.line}>
					{verdict === "like" ? (
						<>
							<Text style={styles.heart}>♥ </Text>
							{who} liked it
						</>
					) : (
						`${who} passed on it`
					)}
				</Text>
			) : null}
		</View>
	);
}

export function HomeTick({
	home,
	on,
	off,
	onOpen,
	onToggle,
}: {
	home: NewHome;
	on: boolean;
	/** As many are ticked as can be sent, and this is not one of them. */
	off: boolean;
	onOpen: () => void;
	onToggle: () => void;
}) {
	const count = home.photoCount ?? 0;
	return (
		<View style={styles.home}>
			<View style={styles.row}>
				<Pressable
					style={({ pressed }) => [styles.opens, pressed && styles.down]}
					onPress={onOpen}
					accessibilityRole="button"
				>
					<View style={styles.photo}>
						{home.photo ? (
							<Image
								resizeMethod="resize"
								source={{ uri: home.photo }}
								style={StyleSheet.absoluteFill}
							/>
						) : null}
						{count > 1 ? (
							<View style={[styles.chip, styles.count]}>
								<Text style={styles.chipTxt}>{count} photos</Text>
							</View>
						) : null}
					</View>
					<View style={styles.text}>
						<View style={styles.marked}>
							<Text style={styles.price}>{dollars(home.price)}</Text>
							<StatusTag status={home.status} />
						</View>
						<Text style={styles.line} numberOfLines={1}>
							{homeSpecs(home)}
						</Text>
						{home.address ? (
							<Text style={styles.line} numberOfLines={1}>
								{home.address}
							</Text>
						) : null}
						<Text style={styles.line} numberOfLines={1}>
							Listed {ago(home.listedAt)}
						</Text>
					</View>
				</Pressable>
				<TickButton
					on={on}
					blocked={off}
					label={home.address ?? "the home"}
					onPress={onToggle}
				/>
			</View>
			<Credit home={home} />
		</View>
	);
}

const styles = StyleSheet.create({
	hero: {
		marginTop: 16,
		borderRadius: radii.btn,
		overflow: "hidden",
		backgroundColor: colors.surface2,
	},
	chip: {
		position: "absolute",
		borderRadius: 12,
		paddingHorizontal: 8,
		paddingVertical: 3,
		backgroundColor: explore.scrim,
	},
	at: { right: 10, bottom: 10 },
	count: { left: 6, bottom: 6 },
	chipTxt: { ...textStyles.note, fontWeight: "600", color: colors.onCard },
	priceLine: {
		flexDirection: "row",
		alignItems: "baseline",
		justifyContent: "space-between",
		gap: 12,
		marginTop: 12,
	},
	bigPrice: { ...textStyles.title2, color: colors.ink },
	specs: { ...textStyles.body, color: colors.ink, marginTop: 3 },
	address: { ...textStyles.body, color: colors.ink2, marginTop: 3 },
	said: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.ink,
		marginTop: 8,
	},
	heart: { color: redline.saved },
	credit: { ...textStyles.note, color: colors.ink3, marginTop: 8 },
	line: { ...textStyles.footnote, color: colors.ink2 },
	head: {
		flexDirection: "row",
		alignItems: "baseline",
		justifyContent: "space-between",
		gap: 10,
		marginTop: 22,
	},
	headName: { ...textStyles.sectionHead, color: colors.ink, flexShrink: 1 },
	home: {
		paddingVertical: 12,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
	},
	row: { flexDirection: "row" },
	opens: {
		flex: 1,
		minWidth: 0,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
	},
	photo: {
		width: 120,
		height: 90,
		borderRadius: 11,
		overflow: "hidden",
		backgroundColor: colors.surface2,
	},
	down: { opacity: 0.8 },
	marked: { flexDirection: "row", alignItems: "center", gap: 8 },
	text: { flex: 1, minWidth: 0 },
	price: { ...textStyles.headline, color: colors.ink },
});
