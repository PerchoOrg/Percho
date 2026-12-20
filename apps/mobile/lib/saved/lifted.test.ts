import { describe, expect, it } from "vitest";
import { type Lifted, lift, withLifted } from "./lifted";

const e = (id: string) => ({ id });
const ids = (list: readonly { id: string }[]) => list.map((x) => x.id);

describe("a save whose heart came off on its tile", () => {
	it("stays where it stood, though the saved list no longer holds it", () => {
		const shown = [e("a"), e("b"), e("c"), e("d")];
		const lifted = lift([], shown, "b");
		expect(lifted).toEqual([{ entry: e("b"), at: 1 }]);
		// The store dropped it.
		expect(ids(withLifted([e("a"), e("c"), e("d")], lifted))).toEqual([
			"a",
			"b",
			"c",
			"d",
		]);
	});

	it("does not jump to the front when its heart is put back", () => {
		const lifted: Lifted<{ id: string }>[] = [{ entry: e("c"), at: 2 }];
		// Saved again: the store has it first.
		const saved = [e("c"), e("a"), e("b"), e("d")];
		expect(ids(withLifted(saved, lifted))).toEqual(["a", "b", "c", "d"]);
	});

	it("keeps several, lifted in any order, each in its own place", () => {
		const all = [e("a"), e("b"), e("c"), e("d"), e("e")];
		let lifted = lift<{ id: string }>([], all, "d");
		lifted = lift(lifted, all, "a");
		lifted = lift(lifted, all, "e");
		expect(ids(withLifted([e("b"), e("c")], lifted))).toEqual([
			"a",
			"b",
			"c",
			"d",
			"e",
		]);
	});

	it("is the saved list itself once the tab has let them go", () => {
		const saved = [e("a"), e("c")];
		expect(withLifted(saved, [])).toEqual(saved);
	});

	it("holds a save once, as it was first drawn", () => {
		const shown = [e("a"), e("b")];
		const once = lift([], shown, "a");
		expect(lift(once, shown, "a")).toBe(once);
		expect(lift(once, shown, "nowhere")).toBe(once);
	});

	it("lands at the end when the list has grown shorter than its place", () => {
		const lifted: Lifted<{ id: string }>[] = [{ entry: e("z"), at: 9 }];
		expect(ids(withLifted([e("a")], lifted))).toEqual(["a", "z"]);
	});
});
