/**
 * Share links (phase335) — one URL per community, city or metro area, the
 * same URL in both directions.
 *
 * Owner's use case: an agent sends a city or community card to a buyer, and
 * the buyer explores everything else from there. So the link is a web page
 * that plays the film and nothing else, with one button to the app
 * (`www.percho.co/watch/c/<slug>`, `/watch/city/<slug>` — phase336; the owner
 * did not want a shared link to open the full web page; `/watch/area/<slug>`
 * for a metro area since phase1467), AND a universal
 * link: `app.json` claims `www.percho.co` and the site's
 * `apple-app-site-association` hands `/watch/*`, `/c/*` and `/city/*` to the
 * app, so a buyer WITH the app lands in the deck with that card in front.
 *
 * `www`, not the apex: `percho.co` answers 308 to `www`, and iOS does not
 * follow a redirect when it fetches the association file.
 */
import type { FeedCardV3 } from "../feed/card-types";
import type { FeedPool } from "../feed/generate-feed";
import { metroAreaCard } from "../feed/metro-area";

export const SHARE_HOST = "https://www.percho.co";

/**
 * `image` and `where` are for an agent's share panel (phase637), which shows
 * what is being shared: the place's picture and the line under its name.
 */
export type ShareTarget =
	| {
			kind: "community";
			slug: string;
			name: string;
			image?: string;
			where?: string;
	  }
	| { kind: "city"; slug: string; name: string; image?: string; where?: string }
	/** A metro area, by its page's slug (phase1470; owner 2026-12-29: 「都做」). */
	| { kind: "area"; slug: string; name: string; image?: string; where?: string }
	/** A home, by its listing id (phase404.12, owner: 「加房子分享」). */
	| { kind: "home"; id: string; name: string };

/**
 * What a deck card shares, or null when it has no page to open: a trade-off
 * card, or a city unit with no city page behind it. A metro area's card
 * shares its own film page (phase1470; it had none until phase1467).
 */
export function shareTargetForCard(card: FeedCardV3): ShareTarget | null {
	if (card.kind === "community") {
		return {
			kind: "community",
			slug: card.slug,
			name: card.name,
			...(card.heroUrl ? { image: card.heroUrl } : {}),
			where: `${card.city}, ${card.state}`,
		};
	}
	if (card.kind === "listing") {
		return { kind: "home", id: card.id, name: card.priceLabel || card.address };
	}
	if (card.kind === "area" && card.unit.areaSlug) {
		return { kind: "area", slug: card.unit.areaSlug, name: card.unit.name };
	}
	if (card.kind === "area" && card.unit.citySlug) {
		return { kind: "city", slug: card.unit.citySlug, name: card.unit.name };
	}
	return null;
}

/**
 * The page a shared card opens — on the web, and in the app when installed.
 *
 * `agentSlug` (phase558): the sharer is an agent, and the page then shows
 * their card under the film (owner: 「agent分享平台的视频没有agent的card」).
 * Not on a home — its page names the listing brokerage, nobody else.
 */
export function shareUrl(target: ShareTarget, agentSlug?: string): string {
	if (target.kind === "home") {
		return `${SHARE_HOST}/watch/home/${encodeURIComponent(target.id)}`;
	}
	const slug = encodeURIComponent(target.slug);
	const by = agentSlug ? `?agent=${encodeURIComponent(agentSlug)}` : "";
	const at = { community: "c", city: "city", area: "area" }[target.kind];
	return `${SHARE_HOST}/watch/${at}/${slug}${by}`;
}

/**
 * What `Share.share` is handed: the link alone (phase337). With a `message`
 * beside it — which ended with the same link — Messages showed it twice
 * (owner: "发送message 会有两个链接"). Alone, it draws one card from the
 * page's own title and film frame.
 */
export function shareContent(
	target: ShareTarget,
	agentSlug?: string,
): { url: string } {
	return { url: shareUrl(target, agentSlug) };
}

/**
 * A shared card as the feed's `shared` param carries it: `community:<slug>`.
 * `area:<slug>` is a metro area (phase1461).
 */
export type SharedRef = { kind: "community" | "city" | "area"; slug: string };

/**
 * A universal link → where the app opens it, or null to let the router take
 * it as it is. Expo Router hands `+native-intent` either a whole URL
 * (`https://www.percho.co/c/x`) or a bare path, so the scheme and host are
 * stripped first.
 *
 * Every community, city or metro area link — the shared film
 * (`/watch/c/<slug>`, `/watch/city/<slug>`, `/watch/area/<slug>`), the web
 * pages (`/c/<slug>`, its `/feed`, `/city/<slug>`, `/area/<slug>`) — opens the
 * SWIPE DECK with that card on top (phase337,
 * owner: "跳转到app的explore页面 不是swipe的页面"); the buyer swipes on from
 * it into everything else. Query and hash are dropped, but for a Community
 * Picks link's `me` (phase1636): the browser it was handed on from, whose
 * answers are the same person's.
 */
export function appPathForSharedPath(path: string): string | null {
	const bare = (path.split(/[?#]/)[0] ?? "").replace(
		/^[a-z][a-z0-9+.-]*:\/\/[^/]*/i,
		"",
	);
	const community = /^(?:\/watch)?\/c\/([^/]+)(?:\/feed)?\/?$/.exec(bare);
	if (community?.[1]) return `/feed?shared=community:${community[1]}`;
	const city = /^(?:\/watch)?\/city\/([^/]+)\/?$/.exec(bare);
	if (city?.[1]) return `/feed?shared=city:${city[1]}`;
	const area = /^(?:\/watch)?\/area\/([^/]+)\/?$/.exec(bare);
	if (area?.[1]) return `/feed?shared=area:${area[1]}`;
	// A shared home opens its own page — which sends a build without homes
	// on to the feed (`app/listing/[id].tsx`).
	const home = /^\/watch\/home\/([^/]+)\/?$/.exec(bare);
	if (home?.[1]) return `/listing/${home[1]}`;
	// An agent's Community Picks open in the app (phase931; owner 「做b」).
	const picks = /^\/p\/([a-z0-9]{6,16})\/?$/.exec(bare);
	if (picks?.[1]) {
		const me = /[?&]me=([a-z0-9]{8,32})(?:[&#]|$)/.exec(path)?.[1];
		return `/picks/${picks[1]}${me ? `?me=${me}` : ""}`;
	}
	// An agent's own link or code (phase1636): connects with them.
	const agent = /^\/messages\/with\/([a-z0-9-]{1,120})\/?$/.exec(bare);
	if (agent?.[1]) return `/messages/with/${agent[1]}`;
	// The link in a message's email (phase1137): the agent's side of the
	// conversation, or the buyer's.
	const client = /^\/messages\/client\/([0-9a-f-]{36})\/?$/.exec(bare);
	if (client?.[1]) return `/agent/clients/${client[1]}`;
	const thread = /^\/messages\/([0-9a-f-]{36})\/?$/.exec(bare);
	if (thread?.[1]) return `/messages/${thread[1]}`;
	return null;
}

/** The feed's `shared` param back into a ref, or null for anything else. */
export function parseSharedParam(value: unknown): SharedRef | null {
	if (typeof value !== "string") return null;
	const m = /^(community|city|area):(.+)$/.exec(value);
	if (!m?.[1] || !m[2]) return null;
	return { kind: m[1] as SharedRef["kind"], slug: decodeURIComponent(m[2]) };
}

/**
 * The feed's `shared` param as a ref the feed has not acted on yet — null once
 * it has been taken (`consumed`). A link that starts the app can leave the
 * param in place after `router.setParams` cleared it, and the deck kept its
 * skeleton for good with Dove Lake's card already in front (owner 2026-12-16:
 * 「打开刚才你给的链接就卡在这个页面」).
 */
export function unconsumedShare(
	value: unknown,
	consumed: string | null,
): SharedRef | null {
	return value === consumed ? null : parseSharedParam(value);
}

/**
 * The deck card for a shared ref, built from the pool the deck is built from
 * — the same card a swipe would have reached — or null while the pool has
 * not loaded it.
 */
export function sharedCardInPool(
	pool: Pick<FeedPool, "communities" | "geoUnits" | "areas">,
	ref: SharedRef,
): FeedCardV3 | null {
	if (ref.kind === "community") {
		// By its id too: a Recent tile's page is named by it, and the page takes
		// either (phase1469).
		return (
			pool.communities.find((c) => c.slug === ref.slug || c.id === ref.slug) ??
			null
		);
	}
	if (ref.kind === "area") {
		const area = pool.areas?.find((u) => u.areaSlug === ref.slug);
		return area ? metroAreaCard(area) : null;
	}
	const unit = pool.geoUnits.find((u) => u.citySlug === ref.slug);
	return unit ? { kind: "area", id: `area-${unit.id}`, unit } : null;
}

/**
 * The deck with `card` as the one in front (at `index`), and no second copy
 * of it further on. Cards already swiped stay where they are.
 */
export function putOnTop(
	deck: readonly FeedCardV3[],
	index: number,
	card: FeedCardV3,
): FeedCardV3[] {
	const rest = deck.slice(index).filter((c) => c.id !== card.id);
	return [...deck.slice(0, index), card, ...rest];
}
