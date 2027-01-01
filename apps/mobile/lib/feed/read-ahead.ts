import {
	areaDetailUrl,
	cityAroundUrl,
	cityDetailUrl,
	communityAroundUrl,
	communityDetailUrl,
} from "../api/base";
import type { FeedCardV3 } from "./card-types";

/**
 * What the deck reads ahead while a film plays (phase778; owner 2026-12-07:
 * 「滑倒一张卡 可以提前下载下一张卡 以及本卡的explore页面！」): the Explore page
 * of the card in front and of the next one, and the page after the next one's
 * film. The next card's film itself is already loading behind it
 * (`CardVideo`). PURE.
 */
export function readAheadUrls(
	front: FeedCardV3 | undefined,
	next: FeedCardV3 | undefined,
): string[] {
	const explore = (c: FeedCardV3 | undefined): string[] => {
		if (c?.kind === "community") return [communityDetailUrl(c.slug)];
		if (c?.kind === "area" && c.unit.citySlug)
			return [cityDetailUrl(c.unit.citySlug)];
		// A metro area's page (phase1461); its film has no page after it.
		if (c?.kind === "area" && c.unit.areaSlug)
			return [areaDetailUrl(c.unit.areaSlug)];
		return [];
	};
	const after = (c: FeedCardV3 | undefined): string[] => {
		if (c?.kind === "community" && c.videoUrl && !c.spotlightBy)
			return [communityAroundUrl(c.id)];
		// A card of photographs has no page after it (phase1554).
		if (c?.kind === "area" && c.unit.citySlug && !c.unit.stills)
			return [cityAroundUrl(c.unit.citySlug)];
		return [];
	};
	return [...explore(front), ...explore(next), ...after(next)];
}
