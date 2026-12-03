/**
 * Drawing the part of a photo its clip must keep on screen (phase600).
 *
 * Owner 2026-12-03: a film was showing one side of a photo and losing the
 * gate and the name in the middle. A model finds the subject; an admin, or
 * the agent whose photo it is, can redraw it on the still in the photo viewer
 * and the film is cut again. The geometry of that drawing lives here; the
 * server keeps the box (`apps/web/lib/poi/subject-box.ts`).
 */

/** [x, y, w, h], normalized to the photo, top-left origin. */
export type SubjectBox = [number, number, number, number];

export type Rect = { x: number; y: number; w: number; h: number };

/** The film's frame, width over height (`CANVAS_W / CANVAS_H` on the server). */
const FRAME_ASPECT = 1080 / 1576;

/** The server refuses a box thinner than this (`MIN_SIDE`). */
const MIN_SIDE = 0.02;

/** Where a photo drawn `contain` sits inside its slot. */
export function containRect(
	photoW: number,
	photoH: number,
	slotW: number,
	slotH: number,
): Rect {
	if (!(photoW > 0 && photoH > 0 && slotW > 0 && slotH > 0)) {
		return { x: 0, y: 0, w: slotW, h: slotH };
	}
	const scale = Math.min(slotW / photoW, slotH / photoH);
	const w = photoW * scale;
	const h = photoH * scale;
	return { x: (slotW - w) / 2, y: (slotH - h) / 2, w, h };
}

/**
 * The box a drag draws: two corners in the photo's own points (the drawn
 * photo's top-left is 0,0), clamped to it. Null for a drag too short to be a
 * box — a tap, or a slip of the finger.
 */
export function dragToBox(
	from: { x: number; y: number },
	to: { x: number; y: number },
	photo: { w: number; h: number },
): SubjectBox | null {
	if (!(photo.w > 0 && photo.h > 0)) return null;
	const unit = (n: number, size: number) => Math.min(1, Math.max(0, n / size));
	const x0 = unit(Math.min(from.x, to.x), photo.w);
	const x1 = unit(Math.max(from.x, to.x), photo.w);
	const y0 = unit(Math.min(from.y, to.y), photo.h);
	const y1 = unit(Math.max(from.y, to.y), photo.h);
	if (x1 - x0 < MIN_SIDE || y1 - y0 < MIN_SIDE) return null;
	const r = (n: number) => Math.round(n * 10_000) / 10_000;
	return [r(x0), r(y0), r(x1 - x0), r(y1 - y0)];
}

/** A box in the drawn photo's points. */
export function boxToRect(
	box: SubjectBox,
	photo: { w: number; h: number },
): Rect {
	return {
		x: box[0] * photo.w,
		y: box[1] * photo.h,
		w: box[2] * photo.w,
		h: box[3] * photo.h,
	};
}

/**
 * Is the box wider than the film's frame can show at once? The film then pans
 * across it instead of holding it still.
 */
export function widerThanFrame(
	box: SubjectBox,
	photoW: number,
	photoH: number,
): boolean {
	if (!(photoW > 0 && photoH > 0)) return false;
	return box[2] > Math.min(1, FRAME_ASPECT / (photoW / photoH));
}
