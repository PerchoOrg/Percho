import { describe, expect, it } from "vitest";
import { NOTE_CLEAR, noteUnderKeyboard } from "./note-box";

describe("noteUnderKeyboard", () => {
	it("is nothing when the whole box is clear of the keyboard", () => {
		expect(noteUnderKeyboard(300, 130, 500)).toBe(0);
		// Exactly its air away.
		expect(noteUnderKeyboard(300, 130, 430 + NOTE_CLEAR)).toBe(0);
	});

	it("is what is under the keyboard, and the air above it", () => {
		// The owner's case: the lines above the keyboard, the button under it.
		expect(noteUnderKeyboard(232, 124, 264)).toBe(92 + NOTE_CLEAR);
	});

	it("rounds up to a whole point, never short", () => {
		expect(noteUnderKeyboard(100.2, 50.3, 140)).toBe(
			Math.ceil(10.5 + NOTE_CLEAR),
		);
	});
});
