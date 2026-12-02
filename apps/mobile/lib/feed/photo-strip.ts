/**
 * The home card's photo strip (phase537) — the layout, as numbers.
 *
 * Owner, 2026-12-02, on `/demos/home-photos-v2`: every photo of the home,
 * WHOLE, one under another, drifting up at a steady speed until the buyer
 * touches it (「匀速滑动 直至手动控制」), a little faster than the demo
 * (「快一点」). FMLS's photos are landscape and the card is portrait: shown
 * whole, two of them fit where the film showed half of one.
 *
 * The strip has no end. Its offset only grows (or shrinks, under a finger),
 * and copy `k` of the gallery sits at `k × length`, so the first photo
 * follows the last without a jump. Only the photos near the window are
 * drawn — a gallery is 60 photos, and decoding all of them twice over would
 * cost hundreds of megabytes.
 *
 * Pure: no react, no react-native.
 */
import type { ListingPhoto } from "./card-types";

/** Drift speed, points a second: a 3:2 photo on a 368 pt card every ~3 s. */
export const STRIP_SPEED = 80;
/** The hairline between two photos. */
export const STRIP_GAP = 3;
/** A photo with no recorded size is drawn at the usual listing shape. */
const DEFAULT_RATIO = 2 / 3;
/** A portrait photo is drawn whole but no taller than this × the width. */
const MAX_RATIO = 1.25;

export interface StripLayout {
	/** Each photo's top within one copy of the gallery. */
	tops: readonly number[];
	/** Each photo's drawn height. */
	heights: readonly number[];
	/** One copy of the gallery, gaps included. */
	length: number;
}

/** Height ÷ width a photo is drawn at. */
export function drawnRatio(photo: Pick<ListingPhoto, "w" | "h">): number {
	if (!photo.w || !photo.h) return DEFAULT_RATIO;
	return Math.min(photo.h / photo.w, MAX_RATIO);
}

export function stripLayout(
	photos: readonly Pick<ListingPhoto, "w" | "h">[],
	width: number,
): StripLayout {
	const tops: number[] = [];
	const heights: number[] = [];
	let y = 0;
	for (const photo of photos) {
		const h = Math.round(width * drawnRatio(photo));
		tops.push(y);
		heights.push(h);
		y += h + STRIP_GAP;
	}
	return { tops, heights, length: y };
}

export interface StripItem {
	/** Copy and photo: stable while the photo stays near the window. */
	key: string;
	index: number;
	/** Position on the endless strip. */
	top: number;
	height: number;
}

/**
 * The photos to draw for a window that starts `offset` points down the
 * endless strip and is `viewport` tall, plus `margin` either side.
 */
export function stripItems(
	layout: StripLayout,
	offset: number,
	viewport: number,
	margin: number,
): StripItem[] {
	const { tops, heights, length } = layout;
	if (length <= 0 || tops.length === 0) return [];
	const from = offset - margin;
	const to = offset + viewport + margin;
	const items: StripItem[] = [];
	for (let k = Math.floor(from / length); k * length < to; k++) {
		for (let i = 0; i < tops.length; i++) {
			const top = k * length + (tops[i] ?? 0);
			const height = heights[i] ?? 0;
			if (top + height <= from || top >= to) continue;
			items.push({ key: `${k}:${i}`, index: i, top, height });
		}
	}
	return items;
}

/**
 * The photo being looked at, counted from 0: the one across a line a third
 * of the way down the window.
 */
export function stripCurrent(
	layout: StripLayout,
	offset: number,
	viewport: number,
): number {
	const { tops, length } = layout;
	if (length <= 0 || tops.length === 0) return 0;
	const y = (((offset + viewport / 3) % length) + length) % length;
	let current = 0;
	for (let i = 0; i < tops.length; i++) {
		if ((tops[i] ?? 0) <= y) current = i;
	}
	return current;
}
