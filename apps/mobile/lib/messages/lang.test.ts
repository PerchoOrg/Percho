/**
 * The lines of messages that are put together or shown by the system
 * (phase1137), in all four other languages: `lib/lang/coverage.test.ts` reads
 * only what a screen writes out in full.
 */
import { tx, txKnown } from "@percho/shared/lang-tx";
import { questionsFor } from "@percho/shared/messages";
import { describe, expect, it, vi } from "vitest";
import { problem } from "../agent/api";
import { messageProblem } from "./api";
import { type MenuItem, openMenu, safetyItems } from "./menu";
import { threadRows } from "./thread";

const shown = vi.hoisted(() => [] as string[]);
vi.mock("react-native", () => ({
	Platform: { OS: "ios" },
	ActionSheetIOS: {
		showActionSheetWithOptions: (o: { options: string[] }) =>
			shown.push(...o.options),
	},
	Alert: {
		alert: (
			title: string,
			body?: string,
			buttons?: { text: string; onPress?: () => void }[],
		) => {
			shown.push(title, ...(body ? [body] : []));
			for (const b of buttons ?? []) shown.push(b.text);
		},
	},
}));
vi.mock("../supabase", () => ({ supabase: {} }));
vi.mock("../install-id", () => ({ installId: async () => "install" }));

const same = (line: string) => line;
const known = (lines: string[]) =>
	lines.flatMap((l) =>
		(["zh", "ko", "es", "vi"] as const)
			.filter((lang) => !txKnown(l, lang))
			.map((lang) => `${lang}: ${l}`),
	);

describe("messages in the other languages", () => {
	it("asks every ready-made question", () => {
		const all = [...questionsFor(null), ...questionsFor("Lantern Ridge")];
		expect(known(all.map((q) => q.text))).toEqual([]);
		expect(tx("How does it compare with Lantern Ridge?", "zh")).toBe(
			"和 Lantern Ridge 比怎么样？",
		);
	});

	it("says the menu, a report and a block", () => {
		shown.length = 0;
		const items: MenuItem[] = [true, false].flatMap((blockedByMe) =>
			safetyItems({
				name: "Vivian",
				blockedByMe,
				act: async () => ({ ok: true, data: null }),
				say: same,
			}),
		);
		openMenu(items, same);
		for (const i of items) i.go();
		expect(shown).toContain("Block Vivian?");
		expect(known(shown)).toEqual([]);
	});

	it("says why a message did not go", () => {
		const no = (status: number, error = "") =>
			({ ok: false, status, error }) as const;
		expect(
			known([
				messageProblem(no(403, "own")),
				messageProblem(no(403, "blocked")),
				messageProblem(no(429)),
				problem(no(0)),
				problem(no(401)),
				problem(no(500)),
			]),
		).toEqual([]);
	});

	it("says when, and to whom", () => {
		const now = new Date(2026, 11, 21, 18, 0);
		const at = (d: Date) => d.toISOString();
		const rows = threadRows(
			[
				new Date(2025, 11, 4, 9, 5),
				new Date(2026, 11, 4, 0, 30),
				new Date(2026, 11, 20, 12, 0),
				new Date(2026, 11, 21, 13, 41),
			].map((d, i) => ({
				kind: "note" as const,
				id: String(i),
				mine: true,
				body: "",
				name: "",
				at: at(d),
			})),
			now,
		);
		const times = rows.flatMap((r) => (r.kind === "time" ? [r.line] : []));
		expect(times).toHaveLength(4);
		expect(known(times)).toEqual([]);
		expect(tx(times[3] ?? "", "zh")).toBe("今天 · 下午 1:41");
		expect(tx(times[0] ?? "", "ko")).toContain("오전 9:05");
		expect(
			known([
				"Message Vivian",
				"Sign in to send this to Vivian",
				"What should Vivian call you?",
				"Get notified when Vivian replies",
				"You blocked Vivian.",
				"Call 770-555-0100",
				"Email vivian@example.com",
				"About Lantern Ridge",
				"Call",
				"You:",
				"4 communities",
			]),
		).toEqual([]);
	});
});
