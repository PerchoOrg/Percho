/**
 * An agent's own link as a code to be read by a camera (phase1636). The dark
 * squares of each row are joined into runs, so it is drawn in plain boxes:
 * nothing native, and a few hundred of them. Pure.
 */
import { create } from "qrcode/lib/core/qrcode";
import { SHARE_HOST } from "../share/share-link";

export type QrRun = { row: number; from: number; length: number };

export function qrRuns(text: string): { size: number; runs: QrRun[] } {
	const { modules } = create(text, { errorCorrectionLevel: "M" });
	const { size } = modules;
	const runs: QrRun[] = [];
	for (let row = 0; row < size; row++) {
		for (let column = 0; column < size; column++) {
			if (!modules.get(row, column)) continue;
			const before = runs[runs.length - 1];
			if (before?.row === row && before.from + before.length === column)
				before.length += 1;
			else runs.push({ row, from: column, length: 1 });
		}
	}
	return { size, runs };
}

/** What connects whoever opens it with this agent: a page on the web, their conversation in the app. */
export const agentLink = (slug: string) =>
	`${SHARE_HOST}/messages/with/${encodeURIComponent(slug)}`;
