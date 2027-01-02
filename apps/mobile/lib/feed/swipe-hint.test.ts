import { txKnown } from "@percho/shared/lang-tx";
import { describe, expect, it } from "vitest";
import { SWIPE_HINTS, hintFade, swipeHintOwed } from "./swipe-hint";

const film = { onFilm: true, onDone: false, backDone: false, canGoBack: false };

describe("swipeHintOwed", () => {
	it("says how to go on over a new phone's first film", () => {
		expect(swipeHintOwed(film)).toBe("on");
	});

	it("says how to come back once there is a card to come back to", () => {
		const swiped = { ...film, onDone: true };
		expect(swipeHintOwed(swiped)).toBe(null);
		expect(swipeHintOwed({ ...swiped, canGoBack: true })).toBe("back");
	});

	it("says neither again, nor over a question", () => {
		const both = { ...film, onDone: true, canGoBack: true, backDone: true };
		expect(swipeHintOwed(both)).toBe(null);
		expect(swipeHintOwed({ ...film, onFilm: false })).toBe(null);
	});
});

describe("the tap that turns a picture", () => {
	const swiped = { ...film, onDone: true, canTurn: true, turnDone: false };

	it("is told once the swipes are, over a film cut into pictures", () => {
		expect(swipeHintOwed(swiped)).toBe("turn");
		expect(swipeHintOwed({ ...swiped, canGoBack: true })).toBe("back");
		expect(swipeHintOwed({ ...swiped, canGoBack: true, backDone: true })).toBe(
			"turn",
		);
		expect(swipeHintOwed({ ...swiped, onDone: false })).toBe("on");
	});

	it("is not told again, nor over a film with no cut", () => {
		expect(swipeHintOwed({ ...swiped, turnDone: true })).toBe(null);
		expect(swipeHintOwed({ ...swiped, canTurn: false })).toBe(null);
	});
});

describe("hintFade", () => {
	it("is whole while the card gives way, gone before the turn is half done", () => {
		expect(hintFade(0)).toBe(1);
		// 38 points of a 377-point turn.
		expect(hintFade(-38 / 377)).toBe(1);
		expect(hintFade(0.26)).toBeCloseTo(0.5);
		expect(hintFade(0.5)).toBe(0);
		expect(hintFade(-1)).toBe(0);
	});
});

describe("the lines", () => {
	it("are in every language", () => {
		for (const { line } of Object.values(SWIPE_HINTS))
			for (const lang of ["zh", "ko", "es", "vi"] as const)
				expect(txKnown(line, lang)).toBe(true);
	});
});
