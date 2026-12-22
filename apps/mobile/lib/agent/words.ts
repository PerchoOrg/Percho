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
	section: "MY SPOTLIGHTS",
	create: "New spotlight",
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
	section: "COMMUNITY PICKS",
	// Owner off `/demos/client-picks-v3`: 「a」.
	create: "Send picks to a client",
	/** The Agent tab's half-width button beside Look up a home (phase977). */
	short: "Send picks",
	one: "Community Picks",
	// Wording of phase900 (owner: 「a 可以」 off the v4 design).
	watch: "Tell me about new homes",
	watchLine: "When one lists in their budget here",
} as const;

/** The people an agent works with, a row each (phase1137). */
export const CLIENTS = "Clients";

/**
 * Look up a home (phase977) — a client's Zillow link or an address, to the
 * community it is in. Owner off `/demos/address-lookup-v2`: 「1a不要那个小图标」.
 */
export const LOOKUP = {
	open: "Look up a home",
	placeholder: "Paste a link or type an address",
	/** What the field reads (phase981; owner: 「多说几个支持的格式 redfin啥的」). */
	formats: [
		"A home’s link from Zillow, Redfin, Realtor.com, Homes.com or Trulia",
		"A link inside a message, pasted whole",
		"A street address, like 850 Lake Medlock Dr, Alpharetta",
	],
	send: "Send to a client",
	nearby: "Filmed nearby:",
} as const;
