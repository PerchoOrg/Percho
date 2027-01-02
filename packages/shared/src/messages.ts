/**
 * Messages between a buyer and an agent (phase1137) — what the app and the
 * server must hold alike: the ready-made questions, the limits, and the shape
 * of a thread. Pure.
 *
 * Owner, 2026-12-21, on the questions of `/demos/agent-messages-v2`: none the
 * app itself answers (「app能看到啊 问点有水平的」: schools, dues), a visit is
 * plainly the agent taking them there (「这里要明确一点就是带着去实地看」), and
 * the rest are ones only somebody who knows the place can answer (「能不能问点
 * 更percho的问题」). Nothing on safety, on how good the schools are or on who
 * lives there: an agent may not answer those (fair housing).
 */

/** A message, at most. */
export const MESSAGE_MAX = 2000;
/** The photos and videos of one message, at most (phase1174). */
export const MEDIA_MAX = 6;
/** Homes an agent sends at once, at most: each is a card of its own in the conversation. */
export const HOMES_MAX = 5;
/** A video in a message, at most, in seconds. */
export const VIDEO_MAX_S = 60;
/** One file of a message, at most: the bucket's own limit. */
export const MEDIA_MAX_BYTES = 50 * 1024 * 1024;
/** A buyer's name, at most. */
export const BUYER_NAME_MAX = 80;

/**
 * Where the server calls that a conversation has something new, and a phone
 * with it on the screen listens (phase1659). The call says that and nothing
 * else: no words and no names are in it, and the phone reads the conversation
 * by its own route, as ever.
 */
export const threadTopic = (threadId: string) => `thread:${threadId}`;
export const THREAD_MOVED = "moved";

export const QUESTION_KEYS = [
	"visit",
	"unseen",
	"street",
	"compare",
	"similar",
] as const;
export type QuestionKey = (typeof QUESTION_KEYS)[number];

export type Question = { key: QuestionKey; text: string };

/**
 * The questions over the message field, in English: the agent gets them so,
 * the buyer reads them in their own language. `liked` is the community they
 * liked last, other than this one.
 */
export function questionsFor(liked: string | null): Question[] {
	return [
		{ key: "visit", text: "Can you show me around in person?" },
		{ key: "unseen", text: "What doesn't the video show?" },
		{ key: "street", text: "Which street here would you pick?" },
		liked
			? { key: "compare", text: `How does it compare with ${liked}?` }
			: { key: "similar", text: "Which other places feel like this?" },
	];
}

/** The community a message was sent from. */
export type MessagePlace = {
	id: string;
	slug: string;
	name: string;
	/** "Suwanee, GA" */
	place: string;
	cover: string | null;
};

/**
 * A home sent in a message (phase1172; owner: 「这里应该允许能分享房子本身」): what
 * its card says, and under it the brokerage and FMLS number the IDX rules ask
 * for beside a home.
 */
export type MessageHome = {
	id: string;
	photo: string | null;
	price: number | null;
	beds: number | null;
	baths: number | null;
	sqft: number | null;
	address: string | null;
	/** The community it is in. */
	community: string | null;
	office: string | null;
	mls: string | null;
};

/**
 * A photo or a video sent in a message (phase1174). `url` is the server's own
 * address for the file, which answers the two people of the thread only: it is
 * asked for with the session's token.
 */
export type MessageMedia = {
	kind: "photo" | "video";
	url: string;
	width: number | null;
	height: number | null;
	/** A video's length. */
	seconds: number | null;
};

/**
 * A home an agent may send a client, among all there are to search (phase1177):
 * the card's facts, and what Homes filters and maps it by.
 */
export type ClientHome = MessageHome & {
	/** Its page on the site, for a client who is sent a link; null where it has none. */
	url: string | null;
	city: string | null;
	lat: number | null;
	lng: number | null;
	listedAt: string;
	/** In a community this client put a heart on. */
	liked: boolean;
	/** In a community of a list of theirs. */
	picked: boolean;
	/** FMLS's own word, "Pending" (phase1676; `fmlsStatusLabel`); absent from an older server. */
	status?: string | null;
};

/** One place of a list in a thread: its cover and the buyer's answer. */
export type ThreadMark = {
	id: string;
	cover: string | null;
	answer: "like" | "maybe" | "pass" | null;
};

/** What a thread holds, oldest first; `mine` is the reader's own. */
export type ThreadItem =
	| {
			kind: "message";
			id: string;
			mine: boolean;
			body: string;
			/** Set when it is a ready-made question as it stands. */
			question: string | null;
			/** The community it was sent from, or the one that was sent: its card, when `body` is empty. */
			community: MessagePlace | null;
			/** The home that was sent (phase1172); absent from an older server. */
			home?: MessageHome | null;
			/** The photos and videos sent, in the order chosen (phase1174); absent from an older server. */
			media?: MessageMedia[];
			/**
			 * The agent passed it on themselves, as a link, and this is the record
			 * of it (phase1182): not sent in the app, and not undelivered.
			 */
			byLink?: boolean;
			/**
			 * Written before the client had an account, and not opened by them yet
			 * (phase1636); the agent's side only.
			 */
			waiting?: boolean;
			at: string;
	  }
	/**
	 * A Community Picks list one side made for the other: the agent for the
	 * buyer, or a buyer who is an agent themselves for this agent (phase1669).
	 */
	| {
			kind: "picks";
			id: string;
			/** The reader made it. */
			mine: boolean;
			code: string;
			title: string;
			/** "4 communities" */
			places: string;
			draft: boolean;
			closed: boolean;
			openedAt: string | null;
			marks: ThreadMark[];
			at: string;
	  }
	/** The answer to one place of a list the reader made. */
	| {
			kind: "act";
			id: string;
			answer: "like" | "maybe" | "pass";
			name: string;
			/** "Too far" */
			reason: string | null;
			at: string;
	  }
	/** What the one it was made for wrote under a place of a list. */
	| { kind: "note"; id: string; mine: boolean; body: string; name: string; at: string };

/** Which side has blocked the other; the reader's own first. */
export type Blocked = "me" | "them" | null;

/** A thread's last message, for its row. */
export type LastMessage = {
	mine: boolean;
	body: string;
	question: string | null;
	/** The name of the community it was sent from. */
	community: string | null;
	/** It carries a home (phase1172); absent from an older server. */
	home?: boolean;
	/** It carries photos and videos, this many of each (phase1174). */
	media?: { photos: number; videos: number };
	at: string;
};

/** The agent as the buyer's thread shows them. */
export type MessageAgent = {
	id: string;
	name: string;
	brokerage: string | null;
	photoUrl: string | null;
	phone: string | null;
	email: string;
};

/**
 * An agent a buyer can find and write to (phase1151): one with a Spotlight on
 * show under their name, and the communities those Spotlights are of.
 */
export type FoundAgent = MessageAgent & {
	communities: { id: string; name: string; place: string }[];
};

/** A row of the buyer's messages. */
export type BuyerThread = {
	id: string;
	agent: MessageAgent;
	last: LastMessage;
	unread: boolean;
};

/** One thread as the buyer reads it. */
export type BuyerThreadPage = {
	id: string;
	agent: MessageAgent;
	blocked: Blocked;
	items: ThreadItem[];
};

/** A person an agent works with: their thread, their lists, or both. */
export type Client = {
	/** The thread's id, or a list's while there is no thread. */
	key: string;
	name: string;
	/**
	 * Null while they have no account. They can be written to all the same
	 * (phase1172): what is written waits, and is theirs when they sign in.
	 */
	threadId: string | null;
	pickIds: string[];
	last: LastMessage | null;
	unread: boolean;
	/** When they came by the agent's own code or link (phase1636); absent when they did not. */
	joinedAt?: string;
	/**
	 * Their name is the one they gave (phase1645), by their account or on a list
	 * they made from a link: no list the agent made has it. It tells the agent who
	 * they say they are, and is never what a client typed by the agent is found by.
	 */
	selfNamed?: boolean;
};

/** An agent as their own code or link shows them (phase1636): no phone, no email. */
export type AgentToConnect = {
	id: string;
	name: string;
	brokerage: string | null;
	photoUrl: string | null;
};

export type ClientPage = {
	client: Client;
	blocked: Blocked;
	items: ThreadItem[];
	/** Other clients of the agent this one can be joined to: lists with no account yet. */
	joins: { key: string; name: string }[];
	/**
	 * How their account came to be this client (phase1636): by opening a list of
	 * theirs, or by the agent's own link. Null before they have one, or when they
	 * wrote first; absent from an older server.
	 */
	joined?: {
		/** The name on the account; null when it has none. */
		name: string | null;
		at: string;
		by: "picks" | "link";
		/** The account does not plainly go by the client's name: "Not Lily?" is asked. */
		doubt: boolean;
	} | null;
};
