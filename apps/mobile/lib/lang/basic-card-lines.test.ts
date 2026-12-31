/**
 * What a card of photographs says (phase1554) is written by the server
 * (`apps/web/lib/basic-cards/card.ts`), so the coverage check does not see it.
 */
import { tx, txKnown } from "@percho/shared/lang-tx";
import { describe, expect, it } from "vitest";

const LINES = [
	"Ask us to make a video tour",
	"Asked ✓",
	"Make it yourself",
	"Couldn’t send the request",
	// A photograph's label
	"Entrance",
	"From the air",
	"Clubhouse",
	"Golf course",
	"On the water",
	"Courts",
	"Playground",
	"Green space",
	"Street",
	"Pool",
];

describe("the lines of a card of photographs", () => {
	it.each(LINES)("%s", (line) => {
		for (const lang of ["zh", "ko", "es", "vi"] as const) {
			expect(txKnown(line, lang)).toBe(true);
		}
	});

	it("is not taken for another line's pattern", () => {
		// "From {x}" and "Ask {x}" would each keep half of it in English.
		expect(tx("From the air", "zh")).toBe("空中俯瞰");
		expect(tx("Ask us to make a video tour", "zh")).toBe("请我们做视频导览");
	});
});
