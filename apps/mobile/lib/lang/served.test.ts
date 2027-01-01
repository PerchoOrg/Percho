import { tx } from "@percho/shared/lang-tx";
import { afterEach, describe, expect, it } from "vitest";
import { useLangStore } from "../../state/lang";
import { clearJsonCache, loadJson, peekJson } from "../net/json-cache";
import { keepWords, servedIn } from "./served";

/** As `components/Text.tsx` draws a line. */
const say = (line: string) => tx(line, "zh", servedIn("zh"));

const inLang = (lang: string, words: unknown) => ({ inLang: { lang, words } });

describe("what the server adds for a language", () => {
	afterEach(clearJsonCache);

	it("is used once a page's answer has brought it, though the line was drawn before", () => {
		const line = "A mill stood here until 1912";
		expect(say(line)).toBe(line);
		keepWords(inLang("zh", { [line]: "这里曾有一座磨坊" }));
		expect(say(line)).toBe("这里曾有一座磨坊");
	});

	it("is added to, page after page", () => {
		keepWords(inLang("zh", { "The first page": "第一页" }));
		const held = servedIn("zh");
		keepWords(inLang("zh", { "The second page": "第二页" }));
		// The same object: no line of the app is drawn again for a page read ahead.
		expect(servedIn("zh")).toBe(held);
		expect(say("The first page")).toBe("第一页");
		expect(say("The second page")).toBe("第二页");
	});

	it("is its own language's, whatever the buyer's is when it arrives", () => {
		keepWords(inLang("ko", { "A line in Korean": "한국어 줄" }));
		expect(say("A line in Korean")).toBe("A line in Korean");
		expect(tx("A line in Korean", "ko", servedIn("ko"))).toBe("한국어 줄");
	});

	it("is nothing in an answer without it, or one that cannot be read", () => {
		for (const answer of [
			null,
			{},
			"no",
			{ inLang: null },
			inLang("fr", { "A French line": "x" }),
			inLang("zh", undefined),
			inLang("zh", { "A bad line": 3 }),
		])
			expect(() => keepWords(answer)).not.toThrow();
		expect(say("A bad line")).toBe("A bad line");
	});

	it("is there before the page is given its data", async () => {
		const read = async () =>
			new Response(
				JSON.stringify(inLang("zh", { "Read ahead of need": "提前读好" })),
			);
		const seen = loadJson("u", () => 0, read).then(() =>
			say("Read ahead of need"),
		);
		expect(await seen).toBe("提前读好");
		expect(peekJson("u", () => 0)).toBeDefined();
	});
});

describe("choosing a language", () => {
	it("wins over the phone's", () => {
		useLangStore.setState({ chosen: null, lang: "zh" });
		useLangStore.getState().choose("en");
		expect(useLangStore.getState()).toMatchObject({ chosen: "en", lang: "en" });
		useLangStore.setState({ chosen: null, lang: "en" });
	});
});
