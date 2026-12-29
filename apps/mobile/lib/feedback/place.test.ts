import { describe, expect, it } from "vitest";
import { feedbackPlace } from "./place";

const AREA = "7b0c9a52-3f0e-4a57-9d55-0a1f6f1f2a11";
const CITY = "1c0c9a52-3f0e-4a57-9d55-0a1f6f1f2a22";

describe("feedbackPlace — what the request says of the page", () => {
	it("files a metro area's page under `area` and its id", () => {
		expect(feedbackPlace({ areaId: AREA })).toEqual({
			screen: "area",
			areaId: AREA,
		});
	});

	it("files a city's and a community's as before", () => {
		expect(feedbackPlace({ cityId: CITY })).toEqual({
			screen: "city",
			cityId: CITY,
		});
		expect(feedbackPlace({ communityId: "c-1" })).toEqual({
			screen: "community",
			communityId: "c-1",
		});
	});

	it("names one place only: the server refuses two ids", () => {
		const both = feedbackPlace({ cityId: CITY, areaId: AREA });
		expect(both).toEqual({ screen: "city", cityId: CITY });
		expect(both).not.toHaveProperty("areaId");
	});

	it("is the You tab's form when no place is named", () => {
		expect(feedbackPlace({})).toEqual({ screen: "you" });
		expect(feedbackPlace({ areaId: "" })).toEqual({ screen: "you" });
		expect(feedbackPlace({ areaId: ["a", "b"] })).toEqual({ screen: "you" });
	});
});
