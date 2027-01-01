import { describe, expect, it } from "vitest";
import { keptHomes } from "./live-homes";

const AT = "2027-01-01T20:00:00.000Z";
const NOW = Date.parse(AT);
const body = JSON.stringify({
	at: AT,
	schools: [],
	places: { a: { has: [], homes: [] } },
});

describe("keptHomes", () => {
	it("opens on the last copy for three days, then waits for a new one", () => {
		expect(keptHomes(body, NOW + 60_000)?.places.has("a")).toBe(true);
		expect(keptHomes(body, NOW + 4 * 24 * 60 * 60_000)).toBeNull();
	});
	it("reads nothing from what is not one", () => {
		expect(keptHomes(null, NOW)).toBeNull();
		expect(keptHomes("{", NOW)).toBeNull();
		expect(keptHomes('{"places":{}}', NOW)).toBeNull();
	});
});
