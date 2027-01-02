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
	// Its line
	"Sold for $370K to $560K",
	"Sold for $1.2M",
	"Asking $370K to $560K",
	"Asking $370K",
	"Pool, tennis, clubhouse, pickleball",
	"Clubhouse, golf, lake, gated entry",
	"Playground, trails, dog park, fitness center",
	"Gated entry",
	"Tennis",
	"Golf, pool",
	"Lake",
	"Trails",
	"Pickleball",
	"Fitness center",
	"Dog park",
	"3 to 5 bedrooms, about 2,900 sq ft",
	"4 bedrooms, about 2,900 sq ft",
	"3 to 5 bedrooms",
	"4 bedrooms",
	"Built 1996 to 2004",
	"Built in 2004",
	"20.1M people, the largest metro area in the U.S.",
	"6.4M people, the 6th largest metro area in the U.S.",
	"82,400 people",
	// A city with no film (phase1686), written by `city:basics`.
	"I-85, 5 min to the nearest on-ramp",
	"Jobs: U.S. Census Bureau, LEHD 2024",
	"Employers: from public web pages",
	"+29% since 2000",
	"since 2000",
	"residents inside the city limits, 2000–2025",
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
