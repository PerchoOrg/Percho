import type { Lang } from "@percho/shared/lang";
import { describe, expect, it } from "vitest";
import { draftLetter, langOfClient, relettered } from "./letter";

const draft = (lang: Lang) =>
	draftLetter("Lily Chen", "Vivian Zhang", { communities: 4, cities: 0 }, lang);

describe("the letter in the client's language", () => {
	it("is drafted in it, signed as before", () => {
		const zh = draft("zh");
		expect(zh.title).toBe("Lily，想带你看看这 4 个小区");
		expect(zh.note.split("\n")[0]).toBe("Lily，你好：");
		expect(zh.note.endsWith("— Vivian")).toBe(true);
		expect(draft("en").title).toBe("Lily, 4 communities I'd love to show you");
	});

	it("is drafted again for another language while it is still the draft", () => {
		expect(relettered(draft("en"), "en", "es", draft)).toEqual(draft("es"));
		expect(relettered(draft("es"), "es", "en", draft)).toEqual(draft("en"));
		// A place was added since.
		const older = {
			...draft("en"),
			title: draft("en").title.replace("4", "3"),
		};
		expect(relettered(older, "en", "ko", draft)).toEqual(draft("ko"));
	});

	it("keeps the half the agent wrote", () => {
		const own = { ...draft("en"), note: "Hi Lily,\n\nThe second one first." };
		const said = relettered(own, "en", "zh", draft);
		expect(said.note).toBe(own.note);
		expect(said.title).toBe(draft("zh").title);
	});
});

describe("the letter on a link for several people", () => {
	it("greets nobody by name, in any of the languages", () => {
		const link = (lang: Lang) =>
			draftLetter(null, "Vivian Zhang", { communities: 4, cities: 0 }, lang);
		expect(link("en").title).toBe("4 communities I'd love to show you");
		expect(link("en").note.split("\n")[0]).toBe("Hi,");
		for (const lang of ["zh", "ko", "es", "vi"] as const) {
			expect(link(lang).title).not.toBe(link("en").title);
			expect(link(lang).note.split("\n")[0]).not.toBe("Hi,");
		}
	});
});

describe("the language a client starts in", () => {
	const list = (clientName: string, createdAt: string, lang?: Lang) => ({
		clientName,
		createdAt,
		...(lang ? { lang } : {}),
	});

	it("is the one of their last list", () => {
		const lists = [
			list("Lily", "2026-12-20", "zh"),
			list("Lily", "2026-12-01", "es"),
			list("Tom", "2026-12-21", "ko"),
		];
		expect(langOfClient(lists, "Lily")).toBe("zh");
		expect(langOfClient(lists, "Ana")).toBe("en");
		// An older server says none.
		expect(langOfClient([list("Lily", "2026-12-20")], "Lily")).toBe("en");
	});
});
