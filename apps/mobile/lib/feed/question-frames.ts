/**
 * The pictures on the place questions' doors (phase427), as files on
 * percho.co (`apps/web/public/question-doors/`, sources in its `CREDITS.md`).
 *
 * Until phase1073 these were frames of Percho's community films, read off
 * Cloudflare Stream by video id. Every re-cut gives a film a new id, so the
 * frames went dark one by one — on 2026-12-19, 24 of 27, and "Established or
 * brand new?" and "What's your ideal Saturday?" showed grey plates. Owner,
 * that day: 「问题和tradeoff卡上的背景不能被动态的视频影响」. Nothing here may
 * point at a film, a Stream thumbnail or a community's cover: the files are
 * copies, cropped by hand, and change only when this file does
 * (`question-frames.test.ts` holds it to that).
 *
 * The photos are the ones the films are made of — FMLS community aerials and
 * entrances, builder and HOA sites — plus a CC0 photograph from Wikimedia
 * Commons; never a Google Places photo, which needs its author shown. A door
 * picture is cropped 3:4 on its subject (the card's doors stand tall); the
 * Saturday grid's are whole (its tiles are wide); a list question's is a wide
 * band.
 *
 * Only a door's first picture is drawn on a two-door card; the second is
 * there because a door needs two to be asked (`SIDE_MIN` in
 * `generate-feed.ts`).
 */
const DOORS = "https://www.percho.co/question-doors";

export const QUESTION_FRAMES = {
	// Three CC0 photographs of the highways themselves — no frame of a
	// neighbourhood film depicts "minutes from the highway".
	nearHighway: [
		`${DOORS}/highway-1.jpg`,
		`${DOORS}/highway-2.jpg`,
		`${DOORS}/highway-3.jpg`,
	],
	// Owner, 2026-12-20, on `/demos/question-review-v1`: 「34用备用的版本」 —
	// questions 3 and 4 show what were their spares.
	matureTrees: [`${DOORS}/established-2.jpg`, `${DOORS}/established-1.jpg`],
	newStreets: [`${DOORS}/brand-new-2.jpg`, `${DOORS}/brand-new-1.jpg`],
	house: [`${DOORS}/house-2.jpg`, `${DOORS}/house-1.jpg`],
	townhome: [`${DOORS}/townhome-2.jpg`, `${DOORS}/townhome-1.jpg`],
	gated: [`${DOORS}/gated-1.jpg`, `${DOORS}/gated-2.jpg`],
	lowerFees: [`${DOORS}/lower-fees-1.jpg`, `${DOORS}/lower-fees-2.jpg`],
	trailsAndWater: [`${DOORS}/saturday-trails.jpg`],
	restaurants: [`${DOORS}/saturday-dining.jpg`],
	club: [`${DOORS}/saturday-club.jpg`],
	quietStreet: [`${DOORS}/saturday-yard.jpg`],
	// The photo over a list question's answers (`card.scene`), where an
	// illustration was until phase1078 (owner: 「最近两个问题也要用照片背景
	// 保持一致」). Cropped wide: the slot is about 2.2 to 1.
	drive: [`${DOORS}/drive.jpg`],
	schools: [`${DOORS}/schools.jpg`],
} as const;
