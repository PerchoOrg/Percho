import { describe, expect, it } from "vitest";
import { panelWords } from "./panel-words";

describe("panelWords", () => {
	it("promises the card only to an agent whose account carries it", () => {
		expect(panelWords(true).link.note).toContain("your card");
		expect(panelWords(true).video.note).toContain("your card");
		const free = panelWords(false);
		expect(free.link.note).toBe("Anyone can watch. Shows your name.");
		expect(free.video.note).toBe("Post it as a Reel.");
	});
	it("names the two buttons the same for everyone", () => {
		for (const w of [panelWords(true), panelWords(false)]) {
			expect(w.link.title).toBe("Send link");
			expect(w.video.title).toBe("Download video");
		}
	});
});
