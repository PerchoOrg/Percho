/**
 * The community explore page for a community that has a profile (phase339):
 * its Facts, then its sections, then where to go on from it.
 *
 * It has been a page of eight long sections (owner 2026-11-15: "太长了 没人会
 * 看这么多"), then one screen of tiles that each opened a sheet (phase339),
 * then small tiles two across, ONE figure each (phase1083). Since phase1540
 * it is seven cards one under another — Price, Homes, Community, Schools,
 * Convenience, Getting around, Crime (`ExploreSections.tsx`) — and no sheet:
 * a buyer taps none of the figures (owner, 2026-12-30), so nothing that
 * matters may wait behind one.
 *
 * A section is drawn only when its block exists: a profile is researched one
 * block at a time, and two of the sections come from the film's photographs,
 * not the profile.
 */
import type { CommunityProfile } from "@percho/shared/community-profile";
import type { PriceTrend } from "@percho/shared/price-trend";
import type { TourSegment } from "@percho/shared/tour-buckets";
import { useMemo } from "react";
import type { CommunityPhotoDTO } from "../../lib/community/detail-dto";
import { linkGroups } from "../../lib/community/explore";
import type { CityCrime } from "../../lib/community/sections";
import { Resources } from "./ExploreParts";
import { ExploreSections } from "./ExploreSections";
import { FactsBlock } from "./Facts";

export function ExploreBody({
	profile,
	place,
	photos,
	segments,
	crime,
	priceTrend,
	beforeResources,
}: {
	profile: CommunityProfile;
	place: { name: string; slug: string; city: string };
	/** The film's stills, for the sections that show the place. */
	photos: readonly CommunityPhotoDTO[] | undefined;
	segments: readonly TourSegment[] | undefined;
	/** What the police who serve it reported; absent where they report none. */
	crime: CityCrime | undefined;
	/** What homes have cost month by month (phase1596). */
	priceTrend: PriceTrend | undefined;
	/** Drawn between the cards and Resources — "You may also like" (phase470). */
	beforeResources?: React.ReactNode;
}) {
	const resources = useMemo(() => linkGroups(profile.links), [profile.links]);

	return (
		<>
			{/* What research found about the place itself, before the figures
			    (phase1210; owner 2026-12-23: 「喜欢codex那个facts 甚至可以放到
			    explore页面里」, and 「可以」 to this place for it). */}
			{profile.facts && (
				<FactsBlock name={place.name} slug={place.slug} facts={profile.facts} />
			)}
			<ExploreSections
				profile={profile}
				place={place}
				photos={photos}
				segments={segments}
				crime={crime}
				priceTrend={priceTrend}
			/>

			{beforeResources}

			<Resources groups={resources} />
		</>
	);
}
