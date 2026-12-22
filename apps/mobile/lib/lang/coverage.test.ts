/**
 * Every line a buyer's screen writes out in full is in the dictionary.
 *
 * A new line drawn with `components/Text` and not added to
 * `packages/shared/src/lang-words/` is English in the other four languages,
 * and nothing on an English phone shows it. This reads the screens' source for
 * the lines that are plain text — between the tags, or a title, a label, a
 * placeholder, an alert's words. A line put together from parts is not seen
 * here; add its pattern with it.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { txKnown } from "@percho/shared/lang-tx";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const ROOT = resolve(__dirname, "../..");

/** Only the owner, an agent or a developer sees these, in English. */
const NOT_A_BUYERS =
	/PhotoViewer|FilmRecutBar|SubjectBoxEditor|SendToClient|app\/account/;

/** The same in every language, or a mark. */
const AS_IT_IS = new Set(["Percho", "Email", "name@example.com"]);

/** On a buyer's screen, for the agent's or a developer's eyes. */
const NOT_FOR_A_BUYER = new Set([
	// The foot of an agent's own preview of a list.
	"app/picks/[code].tsx: Share link",
	// A development bundle's ranking.
	"app/(tabs)/feed.tsx: Scores from this card on",
]);

function sources(dir: string): string[] {
	return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) =>
		e.isDirectory()
			? sources(join(dir, e.name))
			: e.name.endsWith(".tsx")
				? [join(dir, e.name)]
				: [],
	);
}

/** JSX's own rule: a line break and what surrounds it is one space, or none at the ends. */
const drawn = (text: string) =>
	text
		.split("\n")
		.map((l, i, all) => {
			const from = i > 0 ? l.trimStart() : l;
			return i < all.length - 1 ? from.trimEnd() : from;
		})
		.filter(Boolean)
		.join(" ")
		.trim();

function linesOf(file: string): string[] {
	const text = readFileSync(join(ROOT, file), "utf8");
	if (
		!/import \{[^}]*\bText\b[^}]*\} from "[./]+(?:components\/)?Text"/.test(
			text,
		)
	)
		return [];
	const src = ts.createSourceFile(
		file,
		text,
		ts.ScriptTarget.Latest,
		true,
		ts.ScriptKind.TSX,
	);
	const out: string[] = [];
	const visit = (n: ts.Node) => {
		if (ts.isJsxElement(n) && n.openingElement.tagName.getText() === "Text") {
			const words = n.children.filter(ts.isJsxText);
			if (words.length === n.children.length) {
				out.push(drawn(words.map((c) => c.text).join("")));
			}
		}
		if (
			ts.isJsxAttribute(n) &&
			/^(title|label|placeholder|note|line)$/.test(n.name.getText()) &&
			n.initializer &&
			ts.isStringLiteral(n.initializer)
		) {
			out.push(n.initializer.text);
		}
		if (ts.isCallExpression(n) && n.expression.getText() === "Alert.alert") {
			out.push(...n.arguments.filter(ts.isStringLiteral).map((a) => a.text));
		}
		ts.forEachChild(n, visit);
	};
	visit(src);
	return out.filter((l) => /[A-Za-z]{2}/.test(l) && !AS_IT_IS.has(l));
}

describe("the buyer's screens", () => {
	it("write no line the dictionary does not have", () => {
		const missing = [...sources("app"), ...sources("components")]
			.filter((f) => !NOT_A_BUYERS.test(f))
			.flatMap((f) =>
				linesOf(f)
					.filter((l) => !txKnown(l, "zh"))
					.map((l) => `${f}: ${l}`)
					.filter((l) => !NOT_FOR_A_BUYER.has(l)),
			);
		expect(missing).toEqual([]);
	});
});
