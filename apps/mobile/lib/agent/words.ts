/**
 * What an agent's film is called on screen (phase426).
 *
 * Owner 2026-11-28: 「给make a film换个名字？」. "Neighborhood Spotlight" is
 * the format agents already post under — a short piece on one neighbourhood
 * — so it reads as their marketing, not as a production they must shoot.
 * Every screen takes the word from here: renaming it is this file.
 */
export const SPOTLIGHT = {
	one: "Spotlight",
	full: "Neighborhood Spotlight",
	/** The Spotlight page's own title (owner 2026-11-29: 「title就写community spotlight」). */
	page: "Community Spotlight",
	/** The agent's own, as the Agent tab and their page name them. */
	mine: "My Spotlights",
	create: "New spotlight",
	/** In the Agent tab's ＋ (phase1148), beside "New Community Picks". */
	add: "New Spotlight",
	// "spotlight", never "film", on screen (owner 2026-11-29: 「用spotlight 不用film」).
	ask: "Make spotlight",
	making: "We're making your spotlight",
	options: "In your Spotlight",
	// Under the photos on a live Spotlight (phase446; owner 2026-11-29:
	// 「下面再加一个button 说create a new spotlight啥的 如果没有新的照片 就说已经都加进去了」).
	remake: "Make a new version",
	remaking: "New version in production",
	allIn: "All your photos are in this spotlight",
} as const;

/**
 * What sending material agrees to. It was a box to tick before the library
 * opened (phase426); since phase434 it is this line beside the button that
 * sends — choosing the place, or adding to a Spotlight.
 */
export const CONSENT =
	"By continuing you confirm you took these or have the right to use them, and that they are not MLS listing photos.";

/**
 * The states a Spotlight is ever in, as the agent reads them (phase439,
 * owner 2026-11-29: 「就显示状态 设计几个状态」) — one label each, the same on
 * the You tab and the Spotlight's page. "Off" since phase451: a live one its
 * agent switched off.
 */
export const STATE_LABEL = {
	needs_material: "Draft",
	checking: "In production",
	live: "Live",
	not_published: "Needs changes",
	off: "Off",
} as const;

/**
 * An agent's lists of communities for a client (phase888). Owner 2026-12-10,
 * picking the name off `/demos/client-picks-v2`: 「a」 — "Community Picks",
 * the words the agent card on the first open already uses.
 */
export const PICKS = {
	// Owner off `/demos/client-picks-v3`: 「a」.
	create: "Send picks to a client",
	/** In the Agent tab's ＋ (phase1148; owner: 「new community picks or new community tour」). */
	add: "New Community Picks",
	one: "Community Picks",
	// Wording of phase900 (owner: 「a 可以」 off the v4 design).
	watch: "Tell me about new homes",
	watchLine: "When one lists in their budget here",
} as const;

/**
 * What goes into a conversation as cards (phase1678), in its ＋ and over the
 * page they are chosen on — beside Community Picks, a list with a page of its
 * own.
 */
export const CARDS = "Communities and homes";

/** The people an agent works with, a row each (phase1137). */
export const CLIENTS = "Clients";

/**
 * A home looked up (phase977) — a client's Zillow link or an address, to the
 * community it is in: what an agent's answer page says.
 */
export const LOOKUP = {
	send: "Send to a client",
	nearby: "Filmed nearby:",
} as const;
