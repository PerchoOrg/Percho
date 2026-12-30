import type { AreaDetailDTO } from "@percho/shared/area";
/**
 * The body of a metro area's page, under its film and its name — a city's
 * page, part for part (owner 2026-12-29: 「explore页面需要整体和city community
 * 保持一致」):
 *
 *     Facts                All 23 ›     every fact of the area, one block
 *
 *     Where to live                     the sections, a card each, one under
 *     Price                             another (`AreaSections.tsx`,
 *     Work                              phase1551)
 *     Getting around
 *     Weather
 *
 *     Tools                             the area's official sites
 *     Reviews                           what residents wrote, and the field
 *     Sources ›   Something wrong on this page? ›
 *
 * Until phase1551 the sections were four small tiles that each opened a
 * sheet (phase1470). A buyer taps none of the figures (owner, 2026-12-30), so
 * what a sheet held — the parts and their cities, the figure by county, the
 * year by month — is drawn on the page. His rulings on the tiles still hold
 * for the cards: none is there for its own sake (「注意不要为了加方块而加」), and
 * no fact is in one (「已经有facts all 不要重复信息」): the one Facts block with
 * its "All N ›" is the only place they are.
 *
 * No "Upload photos or videos" under the reviews: an upload is filed under a
 * community or a city (`/api/mobile/contributions`), and an area is neither.
 */
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { allFacts, figureSources } from "../../lib/area/page";
import { linkGroups } from "../../lib/community/explore";
import { type ReviewStatus, fetchMyReview } from "../../lib/reviews/reviews";
import { useAuthStore } from "../../state/auth";
import { CreditsFoot } from "../community/CreditsFoot";
import { Resources } from "../community/ExploreParts";
import { FactsBlock } from "../community/Facts";
import { ReviewsSection } from "../community/ReviewsSection";
import { WrongOnPage } from "../community/WrongOnPage";
import { AreaSections } from "./AreaSections";

/** The area's own body leads its links, as a city's own pages lead a city's. */
const AREA_LINK_ORDER = ["Area", "Getting around", "Costs", "Schools"];

export function AreaBody({ data }: { data: AreaDetailDTO }) {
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

	const wrong = areaId ? (
		<WrongOnPage place={{ areaId, name: data.name }} />
	) : null;

	return (
		<>
			{/* Every fact of the area in one block, before the figures, as on a
			    city's page — and nowhere else on the page. */}
			<FactsBlock name={data.name} slug={data.slug} facts={facts} />

			<AreaSections data={data} />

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

			{/* The film's photo credits are on the film; the DTO carries none.
			    "Something wrong" beside the sources, as on a city's page. */}
			{sources ? (
				<CreditsFoot sources={sources} google={[]} beside={wrong} />
			) : (
				wrong
			)}
		</>
	);
}
