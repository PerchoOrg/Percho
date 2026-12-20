import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TRADEOFFS } from "./content";
import { QUESTION_FRAMES } from "./question-frames";

const DOORS = "https://www.percho.co/question-doors/";
const PUBLIC = join(__dirname, "../../../web/public/question-doors");

describe("question pictures", () => {
	it("are files on percho.co, never a film's frame or cover", () => {
		for (const url of Object.values(QUESTION_FRAMES).flat()) {
			expect(url.startsWith(DOORS)).toBe(true);
			expect(existsSync(join(PUBLIC, url.slice(DOORS.length)))).toBe(true);
		}
	});

	// A side without frames falls back to the covers of the places it would
	// bring (`withDoors`), and a cover changes with its film.
	it("light every door of every question asked from those files", () => {
		const frames = new Set<string>(Object.values(QUESTION_FRAMES).flat());
		for (const q of TRADEOFFS) {
			if (!q.places || q.retired || q.look === "list") continue;
			if (q.look === "grid") {
				for (const o of q.options ?? []) {
					expect(o.frame !== undefined && frames.has(o.frame)).toBe(true);
				}
				continue;
			}
			for (const side of [q.left, q.right]) {
				expect(side.frames?.length ?? 0).toBeGreaterThanOrEqual(2);
			}
		}
	});
});
