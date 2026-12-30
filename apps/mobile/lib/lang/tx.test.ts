import { type Lang, langOf } from "@percho/shared/lang";
import { filmUid, parseServed } from "@percho/shared/lang-served";
import { tx, txKnown } from "@percho/shared/lang-tx";
import { PARTS } from "@percho/shared/lang-words";
import { describe, expect, it } from "vitest";
import { TRADEOFFS } from "../feed/content";

const OTHERS = ["zh", "ko", "es", "vi"] as const;

describe("tx", () => {
	it("leaves English, figures and names as they are", () => {
		expect(tx("median price", "en")).toBe("median price");
		expect(tx("$1.5M", "zh")).toBe("$1.5M");
		expect(tx("White Columns", "zh")).toBe("White Columns");
		expect(tx("Milton, GA", "ko")).toBe("Milton, GA");
	});

	it("puts a whole line in the language, its figure kept", () => {
		expect(tx("median price", "zh")).toBe("中位房价");
		expect(tx("$125/mo", "es")).toBe("$125/mes");
		expect(tx("20 min", "ko")).toBe("20분");
		expect(tx("2 homes for sale ›", "vi")).toBe("2 căn đang bán ›");
	});

	it("reads a line however it was typed", () => {
		expect(tx("What’s your\nbudget?", "zh")).toBe("你的预算是多少？");
		expect(tx(" · Top-rated schools", "zh")).toBe(" · 学校顶尖");
	});

	it("says two facts on one line apart", () => {
		expect(tx("to the hospital · flood zone X", "zh")).toBe(
			"到医院 · 洪水分区 X",
		);
		expect(tx("Pool, clubhouse, trails", "zh")).toBe("泳池、会所、步道");
		expect(tx("in Georgia · Buford High School", "zh")).toBe(
			"在 Georgia · Buford 高中",
		);
	});

	it("tells a year from a day", () => {
		expect(tx("Dec 4", "zh")).toBe("12 月 4 日");
		expect(tx("Dec 2026", "zh")).toBe("2026 年 12 月");
		expect(tx("Sat Nov 21", "es")).toBe("sáb 21 nov");
	});

	it("does not take a sentence for a name", () => {
		const line = "Places with the Best Public Schools";
		expect(tx(line, "zh")).toBe(line);
	});

	it("takes the server's line for what it does not know", () => {
		const line = "Most new building is to be infill.";
		expect(tx(line, "zh")).toBe(line);
		expect(tx(line, "zh", { [line]: "新建以填充为主。" })).toBe(
			"新建以填充为主。",
		);
		// And lets go of it with the language it came for.
		expect(tx(line, "zh", {})).toBe(line);
	});
});

describe("the dictionary", () => {
	const words = Object.values(PARTS).flatMap((part) => Object.entries(part));

	it("has each line once", () => {
		const keys = words.map(([key]) => key);
		expect(keys.filter((k, i) => keys.indexOf(k) !== i)).toEqual([]);
	});

	it("says nothing with a hole the English does not have", () => {
		const holes = (s: string) => new Set(s.match(/\{\w\d?\}/g) ?? []);
		const wrong = words.flatMap(([key, said]) =>
			said.flatMap((s) =>
				[...holes(s)]
					.filter((h) => !holes(key).has(h))
					.map((h) => `${key} → ${h}`),
			),
		);
		expect(wrong).toEqual([]);
	});

	it("never says whom a place is for", () => {
		const all = words.flatMap(([, said]) => said).join("\n");
		expect(all).not.toMatch(
			/学区房|适合家庭|para familias|cho gia đình|가족에게/,
		);
	});

	it("knows every question the feed asks", () => {
		const lines = TRADEOFFS.filter((q) => q.places && !q.retired).flatMap(
			(q) => [
				q.prompt,
				q.title,
				q.hint,
				q.topic,
				q.link?.label,
				q.link?.support,
				...[q.left, q.right, ...(q.options ?? [])].flatMap((o) => [
					o.label,
					o.support,
				]),
			],
		);
		const unknown = lines.filter(
			(l): l is string =>
				!!l &&
				// A price band, or the towns along a highway: names and figures.
				!/^[$\d]|^(GA|I)\W\d+ ·/.test(l) &&
				!OTHERS.every((lang) => txKnown(l, lang)),
		);
		expect(unknown).toEqual([]);
	});
});

describe("langOf", () => {
	it("takes the first of the phone's languages the app has", () => {
		const of = (...tags: string[]): Lang => langOf(tags);
		expect(of("zh-Hans-US", "en-US")).toBe("zh");
		expect(of("fr-FR", "es-419", "en")).toBe("es");
		expect(of("fr-FR")).toBe("en");
		expect(of()).toBe("en");
	});
});

describe("what the server adds", () => {
	it("is read, and what is misshapen left out", () => {
		expect(
			parseServed({
				words: { "City incorporation": "建市", bad: 3 },
				films: { a: [[0, 0.1, "穿过石门"], ["x"]], b: "no" },
			}),
		).toEqual({
			words: { "City incorporation": "建市" },
			films: { a: [{ from: 0, to: 0.1, text: "穿过石门" }] },
		});
		expect(parseServed({ error: "unavailable" })).toBeNull();
	});

	it("finds a film by its id", () => {
		expect(
			filmUid(
				"https://videodelivery.net/a976813a113f0233156c57d503fbfe25/manifest/video.m3u8",
			),
		).toBe("a976813a113f0233156c57d503fbfe25");
		expect(filmUid(undefined)).toBeNull();
	});
});
