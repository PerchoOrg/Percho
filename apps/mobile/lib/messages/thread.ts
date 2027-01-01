/**
 * A conversation as it is drawn (phase1137): the time lines between its
 * messages, the community a message was sent from, and a row's words. Pure.
 */
import type {
	LastMessage,
	MessageHome,
	MessageMedia,
	MessagePlace,
	ThreadItem,
} from "@percho/shared/messages";

export type ThreadRow =
	/** "Today · 9:41 AM", over what follows. */
	| { kind: "time"; key: string; line: string }
	/** The community a message was sent from, or the one it sends; `of` is the message. */
	| {
			kind: "about";
			key: string;
			of: string;
			mine: boolean;
			place: MessagePlace;
	  }
	/** The home a message sends (phase1172). */
	| { kind: "home"; key: string; of: string; mine: boolean; home: MessageHome }
	/** The photos and videos a message sends (phase1174). */
	| {
			kind: "media";
			key: string;
			of: string;
			mine: boolean;
			media: MessageMedia[];
	  }
	| { kind: "item"; key: string; item: ThreadItem }
	/** The client's account joined here (phase1636); the agent's side only. */
	| { kind: "joined"; key: string };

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
	/** When the client's account joined, to be said in its place. */
	joinedAt: string | null = null,
): ThreadRow[] {
	const rows: ThreadRow[] = [];
	let last: number | null = null;
	let about: string | null = null;
	let joined =
		joinedAt === null ? Number.POSITIVE_INFINITY : Date.parse(joinedAt);
	const sayJoined = () => {
		rows.push({ kind: "joined", key: "joined" });
		joined = Number.POSITIVE_INFINITY;
	};
	for (const item of items) {
		const at = new Date(item.at);
		if (at.getTime() >= joined) sayJoined();
		if (last === null || at.getTime() - last > GAP_MS) {
			rows.push({
				kind: "time",
				key: `time:${item.id}`,
				line: `${day(at, now)} · ${clock(at)}`,
			});
		}
		last = at.getTime();
		if (item.kind !== "message") {
			rows.push({ kind: "item", key: `${item.kind}:${item.id}`, item });
			continue;
		}
		// A message may be a card and no words (phase1172): a community sent is
		// drawn each time, one a message was only sent from once in a run.
		const said = item.body.trim() !== "";
		if (item.community && (item.community.id !== about || !said)) {
			about = item.community.id;
			rows.push({
				kind: "about",
				key: `about:${item.id}`,
				of: item.id,
				mine: item.mine,
				place: item.community,
			});
		}
		if (item.home) {
			rows.push({
				kind: "home",
				key: `home:${item.id}`,
				of: item.id,
				mine: item.mine,
				home: item.home,
			});
		}
		if (item.media && item.media.length > 0) {
			rows.push({
				kind: "media",
				key: `media:${item.id}`,
				of: item.id,
				mine: item.mine,
				media: item.media,
			});
		}
		if (said) rows.push({ kind: "item", key: `message:${item.id}`, item });
	}
	if (Number.isFinite(joined)) sayJoined();
	return rows;
}

/** What a client's shortlist is kept under (`question`); `SHORTLIST` in the web's rules. */
const SHORTLIST = "shortlist";

/**
 * A shortlist as it is drawn (phase1636): "My shortlist", then a line an
 * answer, its words in the reader's language and the places' names as they are.
 * Null for any other message.
 */
export function shortlistLines(
	item: Pick<LastMessage, "question" | "body">,
): { words: string; names: string | null }[] | null {
	if (item.question !== SHORTLIST) return null;
	return item.body.split("\n").map((line) => {
		const at = line.indexOf(": ");
		return at < 0
			? { words: line, names: null }
			: { words: line.slice(0, at), names: line.slice(at + 2) };
	});
}

/**
 * Where an agent's newest message to a client with no account stands
 * (phase1182; owner, of homes he had sent by text message under which the
 * conversation said "Not delivered": 「这里应该说deliver 了 只是没用app 或者别的
 * 措辞 不然不准确」): passed on by the agent as a link — it reached them, though
 * not in the app — or waiting for them to have the app. Null with no message
 * of the agent's.
 */
export function waitingState(
	items: readonly ThreadItem[],
): "link" | "waiting" | null {
	for (let i = items.length - 1; i >= 0; i--) {
		const item = items[i];
		if (item?.kind === "message" && item.mine)
			return item.byLink ? "link" : "waiting";
	}
	return null;
}

/** The other side wrote something here: a message, or a word under a place of a list. */
export const theyWrote = (items: readonly ThreadItem[]): boolean =>
	items.some((i) => (i.kind === "message" || i.kind === "note") && !i.mine);

/** "Vivian", from "Vivian Xue". */
export const firstName = (name: string): string =>
	name.trim().split(/\s+/)[0] || name;

/**
 * A row's last message, on one line. One with no words is the card it sent,
 * said in `CARD_SENT`'s words, which the reader's language has.
 */
export const lastLine = (last: LastMessage): string =>
	// A shortlist: to the agent what was picked, to its sender that it was sent.
	(last.question === SHORTLIST
		? last.mine
			? (last.body.split("\n")[0] ?? "")
			: last.body.replace(/♥: /, "♥ ").replace(/\n/g, " · ")
		: last.body
	)
		.replace(/\s+/g, " ")
		.trim() ||
	(last.media
		? mediaSent(last.media)
		: last.home
			? CARD_SENT.home
			: last.community
				? CARD_SENT.community
				: "");

/** "Sent a photo", "Sent 3 photos", "Sent a video", "Sent 4 photos and videos". */
export function mediaSent({
	photos,
	videos,
}: { photos: number; videos: number }): string {
	if (videos === 0)
		return photos === 1 ? "Sent a photo" : `Sent ${photos} photos`;
	if (photos === 0)
		return videos === 1 ? "Sent a video" : `Sent ${videos} videos`;
	return `Sent ${photos + videos} photos and videos`;
}

export const CARD_SENT = {
	home: "Sent a home",
	community: "Sent a community",
} as const;

/** Whether a row's last line is the app's own words, to be put in the reader's language. */
export const lastIsOurs = (last: LastMessage): boolean =>
	last.question !== null || last.body.trim() === "";
