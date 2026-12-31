/**
 * A community's page under its name (phase1326): what its Explore page holds
 * and what its feed card opens onto (`components/cards/CardPage.tsx`) — one
 * body, so the two cannot come to say different things.
 *
 * Until then this was `app/community/[slug].tsx`'s own; the notes on what each
 * section is and why are that file's header.
 */
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import type {
	CommunityDetailDTO,
	CommunityReasonDTO,
} from "../../lib/community/detail-dto";
import type { FeedPool } from "../../lib/feed/generate-feed";
import { type ReviewStatus, fetchMyReview } from "../../lib/reviews/reviews";
import { useAuthStore } from "../../state/auth";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";
import { RedlineIcon } from "../cards/redline/RedlineChrome";
import { AlsoLike } from "./AlsoLike";
import { CreditsFoot } from "./CreditsFoot";
import { ExploreBody } from "./ExploreBody";
import { NearbyChart } from "./NearbyChart";
import { ReviewsSection } from "./ReviewsSection";
import { StatBand } from "./StatBand";
import { WrongOnPage } from "./WrongOnPage";

/** Reason row: the resident's own word, its glyph, and its evidence. */
function ReasonRow({ reason }: { reason: CommunityReasonDTO }) {
	return (
		<View style={styles.row}>
			<View style={styles.rowIcon}>
				<RedlineIcon name={reason.icon} size={16} color={colors.ink} />
			</View>
			<View style={styles.rowText}>
				<Text style={styles.rowLabel}>{reason.label}</Text>
				{/*
				 * No fallback line. A reason with no evidence renders as the label
				 * alone — writing "resident-reported" under it would dress an
				 * unevidenced claim as a cited one. 17.7% of communities resolve zero
				 * facts and this is what they look like.
				 */}
				{!!reason.fact && <Text style={styles.rowFact}>{reason.fact}</Text>}
			</View>
		</View>
	);
}

export function CommunityBody({
	data,
	width,
	pool,
}: {
	data: CommunityDetailDTO;
	/** What the body is laid out in: the screen, or the feed's card. */
	width: number;
	/** The feed's own places, where the body stands on it: not read again. */
	pool?: FeedPool | undefined;
}) {
	// The signed-in user's own review, in any status — so the CTA can read
	// "Edit your review" and a pending one can say so. Anon sees only approved
	// rows, so this is skipped without a session.
	const uid = useAuthStore((s) => s.session?.user.id);
	const [myStatus, setMyStatus] = useState<ReviewStatus | null>(null);
	useEffect(() => {
		if (!uid) return;
		let alive = true;
		fetchMyReview(uid, { kind: "community", id: data.id })
			.then((mine) => alive && setMyStatus(mine?.status ?? null))
			.catch(() => {});
		return () => {
			alive = false;
		};
	}, [uid, data.id]);

	/**
	 * The interest chips, de-duplicated.
	 *
	 * `communities.interests` is scraped from Nextdoor verbatim and some
	 * neighbourhoods list the same interest twice — Aberdeen carries "Home
	 * Improvement & DIY" twice, which React reported as `Encountered two
	 * children with the same key` and drew as two identical chips
	 * (owner's device, 2026-09-06). The API de-duplicates now too
	 * (`dedupeLabels` in `apps/web/lib/communities/detail.ts`); this stays
	 * because the app talks to whatever version of the API is deployed, and a
	 * duplicate on the wire must not be able to break this screen again.
	 *
	 * First occurrence wins: the order is Nextdoor's own ranking, which is the
	 * evidence behind the "#N resident interest" sub-lines above.
	 */
	const interests = useMemo(() => {
		const seen = new Set<string>();
		return (data.interests ?? []).filter((label) => {
			const key = label.trim().toLowerCase();
			if (key === "" || seen.has(key)) return false;
			seen.add(key);
			return true;
		});
	}, [data.interests]);

	// A researched community gets the one-screen page (phase339); the rest keep
	// the sections below, which need nothing but the row.
	const profile = data.profile;
	const writeReview = () => {
		if (!uid) {
			router.push("/auth");
			return;
		}
		router.push({
			pathname: "/community/review",
			params: { id: data.id, name: data.name },
		});
	};
	// Photos and videos of the place, for its video (phase646).
	const upload = () => {
		if (!uid) {
			router.push("/auth");
			return;
		}
		router.push({
			pathname: "/contribute",
			params: { communityId: data.id, name: data.name },
		});
	};

	return (
		<>
			{profile && (
				<ExploreBody
					profile={profile}
					place={{ name: data.name, slug: data.slug, city: data.city }}
					photos={data.photos}
					segments={data.tourSegments}
					crime={data.policeCrime ?? data.cityCrime}
					priceTrend={data.priceTrend}
					// Above Resources (owner, 2026-11-29: 「放在resources上面」).
					beforeResources={
						<AlsoLike
							hereId={data.id}
							herePoint={data.center}
							width={width}
							pool={pool}
						/>
					}
				/>
			)}

			{/* Three figures as numerals — the old label/value rows charted. */}
			{!profile && (
				<View style={styles.bandWrap}>
					<StatBand stats={data.stats} />
				</View>
			)}

			{/* Counts of real places, biggest first. The page's densest
			    numbers, and the evidence under half the reasons below. */}
			{!profile && (data.nearby?.length ?? 0) > 0 && (
				<>
					<Text style={styles.sectionHead}>What's nearby</Text>
					<NearbyChart nearby={data.nearby ?? []} />
				</>
			)}

			{/*
			 * The card's three, in the card's order — `communityReasonsAll` is
			 * the one ranking both surfaces use, so these are the exact tiles
			 * the user just tapped. These keep their evidence lines: they are
			 * the key insights the owner's 2026-09-05 note exempts from
			 * "text is not preferred".
			 */}
			{!profile && data.topReasons.length > 0 && (
				<>
					<Text style={styles.sectionHead}>Why people love it</Text>
					<View style={styles.card}>
						{data.topReasons.map((r) => (
							<ReasonRow key={r.label} reason={r} />
						))}
					</View>
				</>
			)}

			{/*
			 * Everything else the neighbourhood stated, as labels only. It was
			 * an icon + label + sentence row each, which on a community stating
			 * ten attributes is ten paragraphs of the page. The numbers those
			 * sentences carried are charted above — no evidence left the page,
			 * it stopped being narrated one line at a time.
			 */}
			{!profile && data.moreReasons.length > 0 && (
				<>
					<Text style={styles.sectionHead}>Also said by residents</Text>
					<View style={styles.chips}>
						{data.moreReasons.map((r) => (
							<View key={r.label} style={styles.chip}>
								<RedlineIcon name={r.icon} size={13} color={colors.ink2} />
								<Text style={styles.chipTxt}>{r.label}</Text>
							</View>
						))}
					</View>
				</>
			)}

			{!profile && interests.length > 0 && (
				<>
					<Text style={styles.sectionHead}>What residents are into</Text>
					{/*
					 * Nextdoor's own per-neighbourhood order, so the ranking is
					 * still readable off the row. The ordinal badges are gone
					 * (owner 2026-09-05, "no need to show numbers") — position
					 * already says what they said.
					 */}
					<View style={styles.chips}>
						{interests.map((it) => (
							<View key={it} style={styles.chip}>
								<Text style={styles.chipTxt}>{it}</Text>
							</View>
						))}
					</View>
				</>
			)}

			{/* The three filmed neighbourhoods most like this one (phase469) —
			    above Resources when the page has its cards; a page without
			    them has no Resources either, so it sits above the reviews. */}
			{!profile && (
				<AlsoLike
					hereId={data.id}
					herePoint={data.center}
					width={width}
					pool={pool}
				/>
			)}

			{/* Reviews, always at the foot, so the door to write one is always
			    visible — an empty section beats a generated one (phase E). */}
			<ReviewsSection
				reviews={data.reviews}
				myStatus={myStatus}
				onWrite={writeReview}
				onUpload={upload}
			/>

			<CreditsFoot
				sources={
					profile
						? profile.sources.map((src) => src.name).join(" · ")
						: "Resident-stated attributes and interests from Nextdoor neighbourhood profiles."
				}
				google={data.photoCredits ?? []}
				// Beside it, not under (owner, 2026-12-29: 「sources something
				// wrong 并排放」).
				beside={
					<WrongOnPage place={{ communityId: data.id, name: data.name }} />
				}
			/>
		</>
	);
}

const styles = StyleSheet.create({
	bandWrap: { marginTop: 16 },
	sectionHead: {
		...textStyles.sectionHead,
		color: colors.ink,
		marginTop: 26,
		marginBottom: 10,
	},
	card: {
		backgroundColor: colors.surface,
		borderRadius: radii.card,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		paddingHorizontal: 14,
	},
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 13,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
	},
	rowIcon: {
		width: 32,
		height: 32,
		borderRadius: radii.pill,
		backgroundColor: colors.surface2,
		alignItems: "center",
		justifyContent: "center",
	},
	rowText: { flex: 1, minWidth: 0 },
	rowLabel: { ...textStyles.headline, color: colors.ink },
	rowFact: {
		...textStyles.caption,
		fontSize: 14,
		color: colors.ink2,
		marginTop: 3,
	},

	chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
	chip: {
		flexDirection: "row",
		alignItems: "center",
		gap: 6,
		paddingHorizontal: 11,
		paddingVertical: 7,
		borderRadius: radii.pill,
		backgroundColor: colors.surface,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
	},
	chipTxt: { ...textStyles.footnote, fontSize: 16, color: colors.ink },
});
