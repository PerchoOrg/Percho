import { describe, expect, it } from "vitest";
import { QUIET_MAP_STYLE } from "./map-style";

const rulesFor = (featureType: string) =>
	QUIET_MAP_STYLE.filter((r) => r.featureType === featureType);
const hidden = (r: (typeof QUIET_MAP_STYLE)[number]) =>
	r.stylers.some((s) => s.visibility === "off");

describe("QUIET_MAP_STYLE", () => {
	it("takes the shops and the transit stops off the map", () => {
		expect(rulesFor("poi.business").some(hidden)).toBe(true);
		expect(rulesFor("transit.station").some(hidden)).toBe(true);
	});

	it("hides no road and no name of a road, a town or a park", () => {
		for (const rule of QUIET_MAP_STYLE.filter(hidden)) {
			expect(rule.featureType).toMatch(/^(poi|transit)/);
			if (rule.featureType === "poi" || rule.featureType === "transit") {
				// Only the pin goes; the name stays.
				expect(rule.elementType).toBe("labels.icon");
			}
		}
	});

	it("leaves the ground alone: a colour on it is drawn mid grey", () => {
		expect(
			QUIET_MAP_STYLE.some((r) => r.featureType?.startsWith("landscape")),
		).toBe(false);
		expect(
			QUIET_MAP_STYLE.some(
				(r) => !r.featureType && r.elementType?.startsWith("geometry"),
			),
		).toBe(false);
	});
});
