/**
 * Which page a "Something wrong on this page?" is about, as the feedback
 * screen's route params carry it and as `POST /api/mobile/feedback` takes it.
 * PURE — `api.ts` beside it loads react-native.
 *
 * A message is about one place at most: the server refuses two ids
 * (`mobileFeedbackSchema`), so the first one named wins here — a community,
 * then a city, then a metro area (`areaId`, phase1468) — and none is the
 * "Send feedback" form on the You tab.
 */
export type FeedbackPlace =
	| { screen: "you" }
	| { screen: "community"; communityId: string }
	| { screen: "city"; cityId: string }
	| { screen: "area"; areaId: string };

const one = (v: string | string[] | undefined): string | undefined =>
	typeof v === "string" && v.length > 0 ? v : undefined;

export function feedbackPlace(params: {
	communityId?: string | string[];
	cityId?: string | string[];
	areaId?: string | string[];
}): FeedbackPlace {
	const communityId = one(params.communityId);
	if (communityId) return { screen: "community", communityId };
	const cityId = one(params.cityId);
	if (cityId) return { screen: "city", cityId };
	const areaId = one(params.areaId);
	if (areaId) return { screen: "area", areaId };
	return { screen: "you" };
}
