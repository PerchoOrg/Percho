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

/** How a clip treats a box — the server's `subjectKeep`. */
export type SubjectKeep = "always" | "text" | "place";

/**
 * What a box does to the film's frame, for showing it as a proposal on the
 * photo (phase606). Rects are normalized to the photo.
 *
 *   now   what the film shows today: the frame on the photo's centre
 *   next  where the frame would sit — a pan's first position
 *   end   a pan's last position; absent when the frame does not pan
 *
 * `change` says which of the three things the box does: "fix" (the subject
 * fits and is held), "pan" (it is wider than the frame and panned across —
 * a place slowly, so the drawn ends are the most it can reach), "shift" (a
 * place too tall for the frame: the frame moves onto its middle). The arithmetic is the server's
 * (`keep_plan` / `sweeps` in generate.py) reduced to where the frame sits.
 */
export function proposalFrames(
	box: SubjectBox,
	keep: SubjectKeep,
	photoW: number,
	photoH: number,
): {
	now: Rect;
	next: Rect;
	end?: Rect;
	change: "fix" | "pan" | "shift";
} | null {
	if (!(photoW > 0 && photoH > 0)) return null;
	const ar = photoW / photoH;
	const w = Math.min(1, FRAME_ASPECT / ar);
	const h = Math.min(1, ar / FRAME_ASPECT);
	const clamp = (n: number, lo: number, hi: number) =>
		Math.min(hi, Math.max(lo, n));
	const now = { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
	const [bx, by, bw, bh] = box;
	// Anything wider than the frame is panned (phase608); a place only sideways,
	// and slowly, so its pan may stop short of the box's ends.
	const pans = bw > w || (bh > h && keep !== "place");
	// Along one axis: inside the frame when it fits, else about its middle.
	const sit = (lo: number, len: number, win: number) =>
		len <= win
			? clamp(clamp(lo + len / 2 - win / 2, lo + len - win, lo), 0, 1 - win)
			: clamp(lo + len / 2 - win / 2, 0, 1 - win);
	if (pans) {
		const y = sit(by, bh, h);
		return {
			now,
			next: { x: clamp(bx, 0, 1 - w), y, w, h },
			end: { x: clamp(bx + bw - w, 0, 1 - w), y, w, h },
			change: "pan",
		};
	}
	return {
		now,
		next: { x: sit(bx, bw, w), y: sit(by, bh, h), w, h },
		change: bh <= h ? "fix" : "shift",
	};
}
