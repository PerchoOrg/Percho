/**
 * The reviews at the foot of a community's page and a city's (phase372).
 *
 * Real people, read by a person before they appear, shown without names. With
 * none yet it is a heading and a blank field (owner 2026-11-22: "comment可以加
 * 一个空白填文字的部分"); the field is the door to the review form, not an input
 * of its own — a review needs its rating and a signed-in writer. With
 * some, the score and the reviews come first and the field
 * stays under them, so the way to add one is always there.
 *
 * It was the community page's own until the city page needed the same thing
 * ("最底下还是要有review 部分").
 *
 * Under the field, "Upload photos or videos" (phase646.5; owner: 「把这个移动
 * 合并到review section里 review可以上传」) — the page's own door to
 * `/contribute`, which was a block of its own above this one for an
 * afternoon. The material goes into the place's video, not into a review.
 */
import {
	Linking,
	Text as NativeText,
	Pressable,
	StyleSheet,
	View,
} from "react-native";
import type { CommunityReviewsDTO } from "../../lib/community/detail-dto";
import { type ReviewStatus, reviewMonth } from "../../lib/reviews/reviews";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { CameraGlyph } from "../CameraGlyph";
import { Text } from "../Text";

export function ReviewsSection({
	reviews,
	myStatus,
	onWrite,
	onUpload,
}: {
	reviews: CommunityReviewsDTO | undefined;
	/** The signed-in person's own review, in any status. */
	myStatus: ReviewStatus | null;
	onWrite: () => void;
	/**
	 * Opens the upload screen for this place. Absent for a metro area: an
	 * upload is filed under a community or a city, and the button is not drawn.
	 */
	onUpload?: (() => void) | undefined;
}) {
	return (
		<View style={styles.block}>
			<Text style={styles.head}>Reviews</Text>
			{reviews && (
				<View style={styles.card}>
					<View style={styles.scoreRow}>
						<Text style={styles.score}>
							{reviews.avgRating.toFixed(1)}
							<Text style={styles.scoreOf}> / 5</Text>
						</Text>
						<Text style={styles.count}>
							{reviews.count} {reviews.count === 1 ? "review" : "reviews"}
						</Text>
					</View>
					{reviews.items.map((r) => (
						<View key={r.id} style={styles.review}>
							<View style={styles.reviewHead}>
								<Text style={styles.stars}>
									{"★".repeat(r.rating)}
									<Text style={styles.starsOff}>
										{"★".repeat(5 - r.rating)}
									</Text>
								</Text>
								<Text style={styles.meta}>
									A resident · {reviewMonth(r.date)}
								</Text>
							</View>
							{/* A resident's own words, as they wrote them. */}
							<NativeText style={styles.body}>{r.body}</NativeText>
							{/* App Store 1.2 (UGC): a way to report, next to every item. */}
							<Pressable
								hitSlop={8}
								accessibilityRole="link"
								onPress={() =>
									Linking.openURL(
										`mailto:hello@percho.co?subject=${encodeURIComponent(`Report review ${r.id}`)}`,
									).catch(() => {})
								}
							>
								<Text style={styles.report}>Report</Text>
							</Pressable>
						</View>
					))}
				</View>
			)}
			<Pressable
				style={({ pressed }) => [styles.field, pressed && styles.fieldPressed]}
				accessibilityRole="button"
				accessibilityLabel={myStatus ? "Edit your review" : "Write a review"}
				onPress={onWrite}
			>
				<Text style={styles.fieldText}>
					{myStatus === "pending"
						? "Your review is waiting to be read. Tap to edit it."
						: myStatus
							? "Edit your review…"
							: "Live here? Tell buyers what it's like…"}
				</Text>
			</Pressable>
			{onUpload && (
				<Pressable
					style={({ pressed }) => [
						styles.upload,
						pressed && styles.fieldPressed,
					]}
					accessibilityRole="button"
					onPress={onUpload}
				>
					<CameraGlyph />
					<Text style={styles.uploadText}>Upload photos or videos</Text>
				</Pressable>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	block: { marginTop: 20, gap: 8 },
	head: { ...textStyles.sectionHead, color: colors.ink },
	card: {
		backgroundColor: colors.surface,
		borderRadius: radii.btn,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		paddingHorizontal: 14,
	},
	scoreRow: {
		flexDirection: "row",
		alignItems: "baseline",
		justifyContent: "space-between",
		paddingVertical: 13,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
	},
	/** The score, printed like a price rather than like a field. */
	score: {
		...textStyles.title1,
		color: colors.ink,
		fontVariant: ["tabular-nums"],
	},
	scoreOf: { ...textStyles.footnote, color: colors.ink2 },
	count: { ...textStyles.footnote, fontSize: 16, color: colors.ink2 },
	review: {
		paddingVertical: 13,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
		gap: 6,
	},
	reviewHead: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
	},
	stars: { fontSize: 16, color: colors.accent, letterSpacing: 1 },
	starsOff: { color: colors.border },
	meta: { ...textStyles.caption, fontSize: 14, color: colors.ink3 },
	body: {
		...textStyles.footnote,
		fontSize: 17,
		color: colors.ink,
		lineHeight: 25,
	},
	report: {
		...textStyles.caption,
		fontSize: 14,
		color: colors.ink3,
		marginTop: 2,
	},
	/** Looks like the review form's own text box, which is where it leads. */
	field: {
		minHeight: 76,
		backgroundColor: colors.surface2,
		borderRadius: radii.btn,
		paddingHorizontal: 14,
		paddingVertical: 12,
	},
	fieldPressed: { opacity: 0.7 },
	fieldText: { ...textStyles.body, color: colors.ink3 },
	upload: {
		minHeight: 48,
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		gap: 8,
		borderRadius: radii.btn,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
	},
	uploadText: { ...textStyles.headline, color: colors.ink },
});
