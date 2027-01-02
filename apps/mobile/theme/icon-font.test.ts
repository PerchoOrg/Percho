/**
 * Guards the icon FONT against the two ways it can silently break.
 *
 * Both failures are invisible to `tsc`: the glyph table is just strings, and the
 * font is a binary asset. A missing codepoint renders a tofu box on a real
 * device and nowhere else, which is exactly the class of bug that shipped the
 * RNSVG red screen (DEVLOG 2026-07-30) — caught only after the owner opened the
 * app. So the invariants are asserted against the actual .ttf bytes here.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
	ICON_ART_WIDTH,
	ICON_GLYPH,
} from "../components/cards/redline/icon-font";

const FONT = join(__dirname, "../assets/fonts/PerchoIcons.ttf");

/**
 * Minimal TrueType `cmap` reader — every codepoint the font can actually draw.
 *
 * Hand-rolled rather than pulled from a dependency: this needs to run in the
 * mobile app's vitest, which has no font tooling, and the only thing required is
 * format 4 / format 12 subtable decoding (~40 lines) rather than a font library.
 */
function codepointsInFont(path: string): Set<number> {
	const buf = readFileSync(path);
	const numTables = buf.readUInt16BE(4);
	let cmapOff = -1;
	for (let i = 0; i < numTables; i++) {
		const rec = 12 + i * 16;
		if (buf.toString("ascii", rec, rec + 4) === "cmap") {
			cmapOff = buf.readUInt32BE(rec + 8);
			break;
		}
	}
	if (cmapOff < 0) throw new Error("no cmap table in font");

	const out = new Set<number>();
	const nSub = buf.readUInt16BE(cmapOff + 2);
	for (let i = 0; i < nSub; i++) {
		const enc = cmapOff + 4 + i * 8;
		const sub = cmapOff + buf.readUInt32BE(enc + 4);
		const format = buf.readUInt16BE(sub);

		if (format === 4) {
			const segX2 = buf.readUInt16BE(sub + 6);
			const ends = sub + 14;
			const starts = ends + segX2 + 2;
			for (let s = 0; s < segX2 / 2; s++) {
				const end = buf.readUInt16BE(ends + s * 2);
				const start = buf.readUInt16BE(starts + s * 2);
				if (start === 0xffff) continue;
				for (let c = start; c <= end; c++) out.add(c);
			}
		} else if (format === 12) {
			const nGroups = buf.readUInt32BE(sub + 12);
			for (let g = 0; g < nGroups; g++) {
				const rec = sub + 16 + g * 12;
				const start = buf.readUInt32BE(rec);
				const end = buf.readUInt32BE(rec + 4);
				for (let c = start; c <= end; c++) out.add(c);
			}
		}
	}
	return out;
}

/** One table of a font file, by its tag. */
function table(buf: Buffer, tag: string): Buffer {
	for (let i = 0; i < buf.readUInt16BE(4); i++) {
		const rec = 12 + i * 16;
		if (buf.toString("ascii", rec, rec + 4) !== tag) continue;
		const at = buf.readUInt32BE(rec + 8);
		return buf.subarray(at, at + buf.readUInt32BE(rec + 12));
	}
	throw new Error(`no ${tag} table in font`);
}

/** The names a font file goes by: family (1), full (4) and PostScript (6). */
function namesInFont(buf: Buffer): Set<string> {
	const name = table(buf, "name");
	const strings = name.readUInt16BE(4);
	const out = new Set<string>();
	for (let i = 0; i < name.readUInt16BE(2); i++) {
		const rec = 6 + i * 12;
		if (![1, 4, 6].includes(name.readUInt16BE(rec + 6))) continue;
		const at = strings + name.readUInt16BE(rec + 10);
		const raw = name.subarray(at, at + name.readUInt16BE(rec + 8));
		// Windows and Unicode records are UTF-16, the Mac's one byte a letter.
		out.add(raw.toString("latin1").replaceAll("\0", ""));
	}
	return out;
}

/** What is drawn, and nothing else: the same bytes `name_by_drawings` hashes. */
function drawings(buf: Buffer): string {
	const hash = createHash("sha256");
	for (const tag of ["cmap", "glyf", "hmtx"]) hash.update(table(buf, tag));
	return hash.digest("hex").slice(0, 8);
}

/**
 * iOS keeps the first font file it was given under a name for as long as the app
 * runs, and a running app takes an update (phase1654), whose arrival deletes the
 * old files. A changed font under its old name turned every icon into a question
 * mark (owner, 2027-01-01). So a font that changes goes by another name.
 */
describe("a changed font goes by another name (phase1667)", () => {
	const font = (file: string) =>
		readFileSync(join(__dirname, "../assets/fonts", file));

	it.each(["PerchoIcons", "PerchoIconsOutline"])(
		"%s is named by its drawings",
		(family) => {
			// Red after a font was changed by hand: run build-icon-font.py.
			const buf = font(`${family}.ttf`);
			expect([...namesInFont(buf)]).toEqual([`${family}-${drawings(buf)}`]);
		},
	);

	it.each([
		["TabBarIcons", "0dfd44a0"],
		["TabBarIconsFill", "7ffb14b5"],
	])("%s has not changed since it was named", (family, was) => {
		// These two still go by the bare name the app asks for. Before one is
		// changed it needs `name_by_drawings`, and the app another name to ask
		// for (`TAB_BAR_FONT`): the bare one would find the old file.
		expect(drawings(font(`${family}.ttf`))).toBe(was);
	});
});

describe("redline icon font", () => {
	const present = codepointsInFont(FONT);

	it("draws every glyph the icon table names", () => {
		const missing = Object.entries(ICON_GLYPH)
			.filter(([, glyph]) => !present.has(glyph.codePointAt(0) as number))
			.map(
				([name, glyph]) => `${name} (U+${glyph.codePointAt(0)?.toString(16)})`,
			);

		// A name added to ICON_GLYPH without re-running pyftsubset lands here.
		expect(missing).toEqual([]);
	});

	it("maps each icon name to exactly one codepoint", () => {
		for (const [name, glyph] of Object.entries(ICON_GLYPH)) {
			expect(Array.from(glyph), `${name} must be a single glyph`).toHaveLength(
				1,
			);
		}
	});

	it("gives every icon name a distinct glyph", () => {
		// Two names sharing a codepoint means one dim is silently wearing
		// another's art — the "Move-in Ready shows a pedestrian" bug class.
		const seen = new Map<string, string>();
		for (const [name, glyph] of Object.entries(ICON_GLYPH)) {
			expect(
				seen.get(glyph),
				`${name} duplicates ${seen.get(glyph)}`,
			).toBeUndefined();
			seen.set(glyph, name);
		}
	});

	it("knows every glyph's art width, for the centring shift", () => {
		// `RedlineIcon` centres the DRAWING, not the em box, because this font
		// draws every glyph flush left in a 1em advance (see ICON_ART_WIDTH).
		// A name added to ICON_GLYPH without a width here would type-error, but
		// a placeholder 1 would silently un-centre it, so the range is checked
		// too: 1 means "art fills the em box", 0 is impossible.
		for (const name of Object.keys(ICON_GLYPH)) {
			const w = ICON_ART_WIDTH[name as keyof typeof ICON_ART_WIDTH];
			expect(w, `${name} art width`).toBeGreaterThan(0);
			expect(w, `${name} art width`).toBeLessThanOrEqual(1);
		}
		expect(Object.keys(ICON_ART_WIDTH).sort()).toEqual(
			Object.keys(ICON_GLYPH).sort(),
		);
	});

	it("gives a glyph its own em box, so no icon is cut at the slot's edge", () => {
		// A fill glyph is drawn 1.18× its slot. Left to measure itself the text
		// was held to the slot and lost what hung over (the heart's right edge
		// in phase400, the phone's handset in phase1658).
		const src = readFileSync(
			join(__dirname, "../components/cards/redline/RedlineChrome.tsx"),
			"utf8",
		);
		expect(src).toMatch(/width: fontSize,\s+height: fontSize,/);
	});

	it("stays subset — the full Phosphor font must never be committed", () => {
		// Phosphor-Fill.ttf is ~440 KB for 1512 glyphs. Ours is ~5 KB for 14.
		expect(readFileSync(FONT).byteLength).toBeLessThan(40_000);
	});

	it("declares expo-font as a real dependency", () => {
		// Regression guard for the 2026-08-01 red screen. `expo-font` was used
		// without being declared, so pnpm's hoisted copy at the repo root got
		// picked up instead of a properly peer-linked one. The hoisted copy has
		// no react of its own, so it resolved the ROOT node_modules/react while
		// the app resolved .pnpm/react@19.1.0 — same version, different path,
		// and Metro keys modules by path. Two React instances means a null
		// dispatcher: "Invalid hook call" / "Cannot read property 'useState' of
		// null" the moment useFonts ran on device.
		//
		// tsc cannot catch this (the phantom import type-checks fine) and it
		// only fails on a real device, so it is asserted here.
		const pkg = JSON.parse(
			readFileSync(join(__dirname, "../package.json"), "utf8"),
		);
		expect(pkg.dependencies["expo-font"]).toBeTruthy();
	});
});
