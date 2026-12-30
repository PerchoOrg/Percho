import { describe, expect, it } from "vitest";
import { bars, change, collapse, ends } from "./rows";

describe("ends", () => {
	it("names an end only when it is clear of the next", () => {
		expect(ends([81, 236, 117], () => 50)).toEqual({ lo: null, hi: 1 });
		expect(ends([46, 69, 54], () => 8)).toEqual({ lo: 0, hi: 1 });
		expect(ends([5, undefined], () => 1)).toEqual({ lo: null, hi: null });
	});
});

describe("bars", () => {
	const row = (values: (number | undefined)[], extra = {}) =>
		bars({ label: "L", values, show: String, ...extra });

	it("draws a bar as long as the figure is large", () => {
		const r = row([50, 100]);
		expect(r?.kind === "bars" && r.cells.map((c) => c?.share)).toEqual([
			0.5, 1,
		]);
	});

	it("marks no lane where neither end is worth having", () => {
		const r = row([50, 100]);
		expect(r?.kind === "bars" && r.cells.some((c) => c?.best)).toBe(false);
	});

	it("is not drawn for too few figures", () => {
		expect(row([undefined, undefined])).toBeNull();
		expect(row([5, undefined], { need: 2 })).toBeNull();
	});

	it("draws no figure at all as none: a rate of 0 is a figure", () => {
		const r = row([0, 5]);
		expect(r?.kind === "bars" && r.cells[0]).toEqual({
			value: "0",
			share: 0,
			best: false,
		});
	});

	it("says once a figure every place has, unless something under it differs", () => {
		expect(row([5, 5])).toEqual({ kind: "same", label: "L", value: "5" });
		expect(row([5, 5], { notes: (i: number) => [`${i}`] })?.kind).toBe("bars");
	});
});

describe("collapse", () => {
	it("keeps a row of yes and no, and of a word some lack", () => {
		const yes = { kind: "words", label: "L", cells: [true, true] } as const;
		expect(collapse({ ...yes, cells: [...yes.cells] }).kind).toBe("words");
		expect(
			collapse({ kind: "words", label: "L", cells: ["a", null] }).kind,
		).toBe("words");
	});
});

it("writes a change with its sign", () => {
	expect([change(14), change(-3)]).toEqual(["+14%", "−3%"]);
});
