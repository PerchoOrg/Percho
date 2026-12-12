import { describe, expect, it } from "vitest";
import { panelTop, scrimPath, tutorialSteps, union } from "./tutorial";

describe("tutorialSteps", () => {
	const buyer = { shared: true, agent: false };

	/** Owner, 2026-12-12: 「一次一个」 (phase989). */
	it("is one thing a step: the card, each control, then each tab", () => {
		expect(
			tutorialSteps({ ...buyer, deckLabel: "Homes" }).map(
				(s) => s.tab ?? s.target,
			),
		).toEqual([
			"card",
			"heart",
			"down",
			"share",
			"deck",
			"explore",
			"search",
			"saved",
			"you",
		]);
	});

	it("leaves out what the card does not have, and adds Agent for an agent", () => {
		const keys = tutorialSteps({ shared: false, agent: true }).map(
			(s) => s.tab ?? s.target,
		);
		expect(keys).not.toContain("share");
		expect(keys).not.toContain("deck");
		expect(keys.slice(-3)).toEqual(["saved", "agent", "you"]);
	});

	it("says what the button over Explore holds", () => {
		const deck = (label: string) =>
			tutorialSteps({ ...buyer, deckLabel: label }).find(
				(s) => s.target === "deck",
			);
		expect(deck("Homes")?.title).toBe("Homes for sale");
		expect(deck("Communities")?.body).toBe(
			"The neighborhoods inside this city.",
		);
	});

	it("names each step once, so its dot has its own key", () => {
		const keys = tutorialSteps({
			shared: true,
			agent: true,
			deckLabel: "Homes",
		}).map((s) => s.tab ?? s.target);
		expect(new Set(keys).size).toBe(keys.length);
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

	it("sits in the middle with no window, and on the foot when told", () => {
		expect(panelTop({ ...page, holes: [] })).toBe(60 + (700 - 170) / 2);
		expect(panelTop({ ...page, holes: [], atFoot: true })).toBe(760 - 170);
	});
});
