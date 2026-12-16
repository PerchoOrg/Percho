import type { FeedCardV3 } from "./card-types";

/**
 * The still a card paints before its film is ready, or `undefined` when the
 * card has none (a trade-off card, an area without a photo).
 *
 * The launch screen waits for this image on the deck's first card
 * (`lib/splash-gate.ts`), so the cross-fade lands on a picture rather than on
 * the dark backdrop behind one.
 */
export function cardPoster(card: FeedCardV3): string | undefined {
	switch (card.kind) {
		case "area":
			return card.unit.heroUrl || undefined;
		case "listing":
			return card.heroUrl || undefined;
		case "community":
			return card.posterUrl || card.heroUrl || undefined;
		case "tradeoff":
			return undefined;
	}
}

/** A home's strip shows two photos at once and draws a window more below. */
const STRIP_PHOTOS_AHEAD = 4;

/**
 * Every picture a card shows the moment it arrives on top: its poster — or,
 * for a home dealt as its photos (`HomePhotoFace`, two or more), the first
 * of the strip. Two of those are in view at once, and the strip starts
 * drifting straight away, so the poster alone left the second one blank
 * while it downloaded (owner, 2026-12-02: 「第二张照片会有短暂空白」).
 */
export function cardStills(card: FeedCardV3): string[] {
	if (card.kind === "listing" && card.photos && card.photos.length > 1) {
		return card.photos.slice(0, STRIP_PHOTOS_AHEAD).map((p) => p.url);
	}
	const poster = cardPoster(card);
	return poster ? [poster] : [];
}
