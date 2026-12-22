/**
 * A conversation as it is drawn (phase1135): the time lines between its
 * messages, the community a message was sent from, and a row's words. Pure.
 */
import type {
	LastMessage,
	MessagePlace,
	ThreadItem,
} from "@percho/shared/messages";

export type ThreadRow =
	/** "Today · 9:41 AM", over what follows. */
	| { kind: "time"; key: string; line: string }
	/** The community the next message was sent from. */
	| { kind: "about"; key: string; mine: boolean; place: MessagePlace }
	| { kind: "item"; key: string; item: ThreadItem };

/** A silence this long is given a time line. */
const GAP_MS = 60 * 60 * 1000;

const MONTHS = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec",
] as const;

/** "9:41 AM", on this phone's clock. */
export function clock(d: Date): string {
	const h = d.getHours();
	const minutes = String(d.getMinutes()).padStart(2, "0");
	return `${h % 12 || 12}:${minutes} ${h < 12 ? "AM" : "PM"}`;
}

/** "Today", "Yesterday", "Dec 4", "Dec 4, 2025". */
export function day(d: Date, now: Date): string {
	const midnight = (x: Date) =>
		new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
	const ago = Math.round((midnight(now) - midnight(d)) / 86_400_000);
	if (ago <= 0) return "Today";
	if (ago === 1) return "Yesterday";
	const date = `${MONTHS[d.getMonth()]} ${d.getDate()}`;
	return d.getFullYear() === now.getFullYear()
		? date
		: `${date}, ${d.getFullYear()}`;
}

/** A row's time: the clock today, the day before that. */
export function rowTime(iso: string, now: Date): string {
	const d = new Date(iso);
	const word = day(d, now);
	return word === "Today" ? clock(d) : word;
}

/** The thread's rows, oldest first. */
export function threadRows(
	items: readonly ThreadItem[],
	now: Date,
): ThreadRow[] {
	const rows: ThreadRow[] = [];
	let last: number | null = null;
	let about: string | null = null;
	for (const item of items) {
		const at = new Date(item.at);
		if (last === null || at.getTime() - last > GAP_MS) {
			rows.push({
				kind: "time",
				key: `time:${item.id}`,
				line: `${day(at, now)} · ${clock(at)}`,
			});
		}
		last = at.getTime();
		if (
			item.kind === "message" &&
			item.community &&
			item.community.id !== about
		) {
			about = item.community.id;
			rows.push({
				kind: "about",
				key: `about:${item.id}`,
				mine: item.mine,
				place: item.community,
			});
		}
		rows.push({ kind: "item", key: `${item.kind}:${item.id}`, item });
	}
	return rows;
}

/** "Vivian", from "Vivian Xue". */
export const firstName = (name: string): string =>
	name.trim().split(/\s+/)[0] || name;

/** A row's last message, on one line. */
export const lastLine = (last: LastMessage): string =>
	last.body.replace(/\s+/g, " ").trim();
