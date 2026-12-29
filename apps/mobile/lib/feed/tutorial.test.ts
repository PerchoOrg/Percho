import { describe, expect, it } from "vitest";
import { PAGE_IN_CARD } from "./card-page";
import {
	TUTORIAL_STEPS,
	panelTop,
	scrimPath,
	tutorialOwed,
	tutorialSteps,
	union,
} from "./tutorial";

describe("TUTORIAL_STEPS", () => {
	/**
	 * Owner, 2026-12-12: 「一次一个」 (phase989); 2026-12-20: the short one
	 * (phase1083) — no share, no deck, no tabs; no thumbs-down since
	 * phase1084 took it off the card. The swipe up is the last: it ends the
	 * walk-through by being done (phase1326).
	 */
	it("is three steps, one thing each: the swipe, the heart, the swipe up", () => {
		expect(tutorialSteps(true).map((s) => s.target)).toEqual([
			"card",
			"heart",
			"page",
		]);
	});

	/**
	 * Owner, 2026-12-29: 「把拉出的那个新版本放到一边」 — no page in the card,
	 * so no step may wait for one to open. The third is the Explore button, as
	 * before phase1326.
	 */
	it("ends on the Explore button with the in-card page set aside", () => {
		const steps = tutorialSteps(false);
		expect(steps.map((s) => s.target)).toEqual(["card", "heart", "explore"]);
		expect(steps[2]?.title).toBe("Explore");
	});

	it("is the steps of the switch as it stands", () => {
		expect(TUTORIAL_STEPS).toEqual(tutorialSteps(PAGE_IN_CARD));
	});
});

describe("tutorialOwed", () => {
	it("owes the swipe up by itself only while a card has a page", () => {
		expect(tutorialOwed(true, false, true)).toBe(true);
		expect(tutorialOwed(true, false, false)).toBe(false);
	});

	it("is owed to who has not been through it, and not again after", () => {
		for (const inCard of [true, false]) {
			expect(tutorialOwed(false, false, inCard)).toBe(true);
			expect(tutorialOwed(true, true, inCard)).toBe(false);
		}
	});
});

describe("union", () => {
	it("holds both boxes", () => {
		expect(
			union(
				{ x: 10, y: 20, width: 30, height: 10 },
				{ x: 50, y: 0, width: 10, height: 50 },
			),
		).toEqual({ x: 10, y: 0, width: 50, height: 50 });
	});
});

describe("scrimPath", () => {
	it("is the page alone with no hole", () => {
		expect(scrimPath(100, 200, [])).toBe("M0 0H100V200H0Z");
	});

	it("adds one closed rounded box per hole", () => {
		const d = scrimPath(100, 200, [
			{ x: 10, y: 10, width: 40, height: 40 },
			{ x: 10, y: 100, width: 80, height: 30 },
		]);
		expect(d.match(/Z/g)).toHaveLength(3);
		expect(d).toContain("M28 10H32A18 18 0 0 1 50 28");
		// A hole lower than twice the radius is rounded by half its height.
		expect(d).toContain("M25 100H75A15 15 0 0 1 90 115");
	});
});

describe("panelTop", () => {
	const page = { topLimit: 60, bottomLimit: 760, panelHeight: 170, gap: 16 };

	it("puts the words under a window near the top, snug against it", () => {
		const heart = { x: 280, y: 150, width: 52, height: 52 };
		expect(panelTop({ ...page, holes: [heart] })).toBe(150 + 52 + 16);
	});

	it("puts them over a window near the foot, snug against it", () => {
		const explore = { x: 290, y: 620, width: 80, height: 70 };
		expect(panelTop({ ...page, holes: [explore] })).toBe(620 - 16 - 170);
	});

	it("never under the status bar, nor past the foot", () => {
		// No room on either side: the larger stretch, held inside the page.
		const tall = { x: 10, y: 100, width: 370, height: 560 };
		const top = panelTop({ ...page, holes: [tall] });
		expect(top).toBeGreaterThanOrEqual(60);
		expect(top + 170).toBeLessThanOrEqual(760);
	});

	it("goes between two windows at both ends of the page", () => {
		const box = { x: 16, y: 70, width: 300, height: 44 };
		const map = { x: 150, y: 700, width: 90, height: 44 };
		const top = panelTop({ ...page, holes: [box, map] });
		expect(top).toBeGreaterThan(70 + 44);
		expect(top + 170).toBeLessThan(700);
	});

	it("sits in the middle with no window", () => {
		expect(panelTop({ ...page, holes: [] })).toBe(60 + (700 - 170) / 2);
	});
});
