/**
 * The house a lookup is about, when it is for sale (phase981; owner: 「搜索
 * 结果也要显示房子 我们有这个资源」) — from the FMLS feed, live: its
 * photographs to swipe through, the price, rooms and size, and under them the
 * listing brokerage and FMLS number the IDX rules ask for beside a home, then
 * the disclosure. Nothing is said about the house beyond the feed's own
 * figures. A home that also has a page in the app opens it.
 */
import { fmlsNumberLabel } from "@percho/shared/fmls";
import {
	Image,
	Pressable,
	ScrollView,
	StyleSheet,
	View,
	useWindowDimensions,
} from "react-native";
import type { FeedHome } from "../../lib/lookup/api";
import { homeLines } from "../../lib/place/lines";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { FmlsDisclosure } from "../FmlsDisclosure";
import { Text } from "../Text";

export function HouseForSale({
	home,
	onOpen,
}: {
	home: FeedHome;
	/** Set when the home has its own page in the app. */
	onOpen?: () => void;
}) {
	const { width } = useWindowDimensions();
	const photoW = Math.round((width - 40) * 0.82);
	const photoH = Math.round(photoW * 0.68);
	const lines = homeLines({
		address: home.address,
		city: home.place,
		...(home.price ? { price: home.price } : {}),
		...(home.beds ? { beds: home.beds } : {}),
		...(home.baths ? { baths: home.baths } : {}),
		...(home.sqft ? { sqft: home.sqft } : {}),
	});
	const courtesy = [
		home.office ? `Listing courtesy of ${home.office}` : null,
		fmlsNumberLabel(home.mls),
	]
		.filter(Boolean)
		.join(" · ");

	return (
		<View style={styles.box}>
			{home.photos.length > 0 ? (
				<ScrollView
					horizontal
					showsHorizontalScrollIndicator={false}
					contentContainerStyle={styles.strip}
					snapToInterval={photoW + 8}
					decelerationRate="fast"
				>
					{home.photos.map((url) => (
						<Pressable key={url} onPress={onOpen} disabled={!onOpen}>
							<Image
								resizeMethod="resize"
								source={{ uri: url }}
								style={[styles.photo, { width: photoW, height: photoH }]}
							/>
						</Pressable>
					))}
				</ScrollView>
			) : null}
			<Pressable
				style={styles.text}
				onPress={onOpen}
				disabled={!onOpen}
				accessibilityRole={onOpen ? "button" : "text"}
			>
				<View style={styles.priceRow}>
					{lines.price ? <Text style={styles.price}>{lines.price}</Text> : null}
					{home.status !== "Active" ? (
						<Text style={styles.status}>{home.status}</Text>
					) : null}
				</View>
				{lines.figures.length > 0 ? (
					<Text style={styles.figures}>{lines.figures.join(" · ")}</Text>
				) : null}
				<Text style={styles.address}>
					{home.address}, {home.place}
				</Text>
				{courtesy ? <Text style={styles.courtesy}>{courtesy}</Text> : null}
				{onOpen ? <Text style={styles.open}>See this home ›</Text> : null}
			</Pressable>
			<FmlsDisclosure variant="results" style={styles.fmls} />
		</View>
	);
}

const styles = StyleSheet.create({
	box: { marginBottom: 16 },
	fmls: { paddingHorizontal: 20, paddingTop: 10 },
	strip: { gap: 8, paddingHorizontal: 20 },
	photo: { borderRadius: radii.tile, backgroundColor: colors.surface2 },
	text: { paddingHorizontal: 20, paddingTop: 10 },
	priceRow: { flexDirection: "row", alignItems: "baseline", gap: 10 },
	price: { ...textStyles.title2, color: colors.ink },
	status: { ...textStyles.footnote, fontWeight: "600", color: colors.ink2 },
	figures: { ...textStyles.body, color: colors.ink, marginTop: 2 },
	address: { ...textStyles.footnote, color: colors.ink2, marginTop: 2 },
	courtesy: { ...textStyles.caption, color: colors.ink2, marginTop: 4 },
	open: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.cta,
		marginTop: 6,
	},
});
