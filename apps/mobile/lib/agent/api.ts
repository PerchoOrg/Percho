/**
 * The app's calls to `/api/mobile/agent/*` (phase426) — becoming an agent,
 * reading where picked photos were taken, and an agent's films. Every call
 * carries the session token; the server acts only for the user it names.
 * Shapes mirror `apps/web/lib/agent-films/server.ts`.
 */
import type { FinderFilters, FinderKind } from "@percho/shared/finder";
import type { Lang } from "@percho/shared/lang";
import type {
	Client,
	ClientHome,
	ClientPage,
	MessageHome,
} from "@percho/shared/messages";
import { apiBase } from "../api/base";
import type { SentMedia } from "../messages/media";
import { supabase } from "../supabase";

export type AgentCard = {
	id: string;
	/** For the share link: `/watch/c/<community>?agent=<slug>`. */
	slug: string;
	name: string;
	brokerage: string | null;
	phone: string | null;
	email: string;
	licence: string | null;
	photoUrl: string | null;
	/** A recorded voice exists; "My voice" narration may be chosen. */
	hasVoice: boolean;
	/**
	 * The share sheet offers the film as a video file (phase592) — switched on
	 * per agent. Absent from an older server, and from the routes that answer
	 * with the card alone (photo, voice).
	 */
	canShareVideo?: boolean;
	/**
	 * The paid part (phase637): their card is on the page a link opens and on
	 * the film's last page. Without it the page names them in one line and the
	 * film ends on Percho alone. Absent like `canShareVideo`.
	 */
	shareCard?: boolean;
	/**
	 * The owner: the photo viewer shows each photo's framing proposal with
	 * Approve / Redraw / Delete, and a film's page offers its re-cut (phase611).
	 */
	canReviewPhotos?: boolean;
};

export type Place = {
	id: string;
	slug?: string;
	name: string;
	city: string | null;
	state: string;
};

export type FoundPlace = Place & {
	/** Picked items taken there. */
	count: number;
	/** Picked items with a location at all. */
	located: number;
	/** It already has Percho's film — the agent's is then a version of it. */
	hasFilm: boolean;
};

export type FilmState =
	| "needs_material"
	| "checking"
	| "live"
	| "not_published"
	/** A live Spotlight its agent switched off (phase451). */
	| "off";

export type FilmListItem = {
	id: string;
	community: Place;
	status: "draft" | "submitted" | "live" | "rejected";
	line: { state: FilmState; detail: string };
	items: number;
	/** Another agent's Spotlight, listed for the super admin (phase475). */
	agentName?: string;
	coverUrl: string | null;
};

export type FilmMedia = {
	id: string;
	kind: "photo" | "video";
	status: "uploaded" | "ready" | "not_used";
	reason: string | null;
	inCommunity: boolean;
	durationS: number | null;
	/** The grid's square thumbnail (a video's frame). */
	url: string | null;
	/** What a tap opens: the photo at screen size, or the video's stream (phase445). */
	fullUrl?: string | null;
};

export type FilmOptions = {
	showName: boolean;
	narration: "percho" | "agent";
	/** The agent's photo speaks the narration in the corner (phase475). */
	portrait?: boolean;
	/** False: the portrait is not switched on for this agent (phase505). Absent from an older server. */
	portraitAllowed?: boolean;
};

/** Matches the server's MAX_ITEMS (`apps/web/lib/agent-films/rules.ts`). */
export const MAX_ITEMS = 40;

export type FilmDetail = Omit<FilmListItem, "items" | "coverUrl"> & {
	missing: string | null;
	media: FilmMedia[];
	/** The finished Spotlight, once Percho has made one. */
	film: { url: string; poster: string } | null;
	options: FilmOptions;
	/**
	 * A new version (phase446): material added since the current cut, and
	 * whether the agent has asked for it. Absent from an older server.
	 */
	remake?: { newItems: number; state: "none" | "available" | "requested" };
	/** The Spotlight's agent — another one's for the super admin (phase475). */
	owner?: AgentCard | null;
	/** False when the agent switched it off (phase451). Absent from an older server. */
	active?: boolean;
	/** The super admin may publish it: submitted, its film made (phase555). */
	canPublish?: boolean;
	/** Each voice's cut: ready, being made, or never asked for (phase472). */
	voices?: {
		percho: "ready" | "making" | null;
		agent: "ready" | "making" | null;
	};
};

/** One item's upload, as the server prepared it. */
export type UploadTarget =
	| {
			mediaId: string;
			kind: "photo";
			url: string;
			method: "PUT";
			contentType: string;
	  }
	| {
			mediaId: string;
			kind: "video";
			url: string;
			method: "POST";
			field: string;
	  };

export type NewMedia = {
	kind: "photo" | "video";
	mime?: string;
	bytes: number;
	durationS?: number;
	width?: number | null;
	height?: number | null;
	takenAt?: string | null;
	lat?: number | null;
	lng?: number | null;
};

export type Result<T> =
	| { ok: true; data: T }
	| { ok: false; status: number; error: string };

type Init = { method?: string; body?: unknown };

/** One of the agent's own routes. */
const call = <T>(path: string, init?: Init) =>
	apiCall<T>(`/agent${path}`, init);

/** `/api/mobile{path}` as whoever is signed in. */
export async function apiCall<T>(
	path: string,
	init?: Init,
): Promise<Result<T>> {
	const { data } = await supabase()
		.auth.getSession()
		.catch(() => ({ data: { session: null } }));
	const token = data.session?.access_token;
	if (!token) return { ok: false, status: 401, error: "sign_in_required" };
	try {
		const res = await fetch(`${apiBase()}/api/mobile${path}`, {
			method: init?.method ?? "GET",
			headers: {
				Authorization: `Bearer ${token}`,
				...(init?.body !== undefined
					? { "Content-Type": "application/json" }
					: {}),
			},
			...(init?.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
		});
		const json = (await res.json().catch(() => ({}))) as Record<
			string,
			unknown
		>;
		if (!res.ok) {
			const error =
				typeof json.missing === "string"
					? json.missing
					: json.error === "voice_refused" && typeof json.message === "string"
						? `voice: ${json.message}`
						: String(json.error ?? res.status);
			return { ok: false, status: res.status, error };
		}
		return { ok: true, data: json as T };
	} catch {
		return { ok: false, status: 0, error: "offline" };
	}
}

export const getAgent = () => call<{ agent: AgentCard }>("");

/**
 * A film's MP4, for sharing as a file (phase592). `url` is null while
 * Cloudflare is still making it — ask again.
 */
export const prepareShareVideo = (target: {
	kind: "community" | "city";
	slug: string;
}) =>
	call<{ url: string | null; percent: number }>("/share-video", {
		method: "POST",
		body: target,
	});

/** The part of a photo its clip must keep on screen: [x, y, w, h], normalized. */
type SubjectBox = [number, number, number, number];

/** A photo's box, and whether this agent may redraw it (phase600). */
export const getSubjectBox = (photoId: string) =>
	call<{
		canEdit: boolean;
		box: SubjectBox | null;
		source: string | null;
		/** The film still shows the clip rendered before this box. */
		awaitsRecut?: boolean;
		/** How a clip treats the box (phase606): shown whole, panned if lettering, or aimed at. */
		keep?: "always" | "text" | "place";
		width?: number | null;
		height?: number | null;
		/** The photo has been taken out; it leaves the film at the next re-cut. */
		deleted?: boolean;
		/** The newest ruling a person made on this box; null when nobody has looked. */
		ruling?: {
			verdict: "approved" | "redrawn" | "none";
			reason: string | null;
			at: string;
		} | null;
	}>(`/subject-box?photo=${encodeURIComponent(photoId)}`);

/**
 * Save a redrawn box — `null` says the photo has no single subject. Only the
 * box is stored; the film changes when `recutForSubjectBox` is asked for.
 */
export const saveSubjectBox = (
	photoId: string,
	box: SubjectBox | null,
	reason?: string,
) =>
	call<{ box: SubjectBox | null; awaitsRecut?: boolean }>("/subject-box", {
		method: "POST",
		body: { photoId, box, ...(reason ? { reason } : {}) },
	});

/**
 * Take a photo out (phase611): a duplicate, an unclear one, one that says
 * nothing. It leaves the film at the next re-cut.
 */
export const deletePhoto = (photoId: string, reason?: string) =>
	call<{ ok: boolean }>("/subject-box", {
		method: "POST",
		body: { photoId, delete: true, ...(reason ? { reason } : {}) },
	});

/** What a re-cut of a community's film would change, and whether one is on its way. */
export type FilmChanges = {
	deleted: number;
	reframed: number;
	/** Model proposals not ruled on; a re-cut leaves them alone (phase612). */
	proposals?: number;
	busy: boolean;
	/** Where the re-cut stands (phase623); absent from an older server. */
	stage?: RecutStage;
};

/** The server's stages of a re-cut. */
export type RecutStage =
	| "idle"
	| "rendering"
	| "queued"
	| "assembling"
	| "failed";

/** Whose film: a community's or a city's (phase612). */
export type FilmKind = "community" | "city";

export const getFilmChanges = (kind: FilmKind, slug: string) =>
	call<FilmChanges>(
		`/film-recut?kind=${kind}&slug=${encodeURIComponent(slug)}`,
	);

/**
 * Re-cut a film with every ruling made on its photos — deleted shots
 * removed, approved framings applied. The film changes a few minutes later.
 */
export const recutFilm = (kind: FilmKind, slug: string) =>
	call<{ removed: number; rendering: number; rewritten: number }>(
		"/film-recut",
		{ method: "POST", body: { kind, slug } },
	);

/** "The proposed box is right" — kept with the reason, if one was given (phase606). */
export const approveSubjectBox = (photoId: string, reason?: string) =>
	call<{ ok: boolean }>("/subject-box", {
		method: "POST",
		body: { photoId, approve: true, ...(reason ? { reason } : {}) },
	});

/**
 * Put the photo's box in the film (phase601): its clips are rendered again
 * and the films that show them cut again, a few minutes. `requeued` is how
 * many clips; 0 means there was nothing of this photo's to re-make.
 */
export const recutForSubjectBox = (photoId: string) =>
	call<{ requeued: number }>("/subject-box", {
		method: "POST",
		body: { photoId, recut: true },
	});

export const joinAsAgent = (card: {
	name: string;
	brokerage: string;
	phone: string | null;
	email: string | null;
	licence: string | null;
}) => call<{ agent: AgentCard }>("", { method: "POST", body: card });

export const placeFromPoints = (points: { lat: number; lng: number }[]) =>
	call<{ place: FoundPlace | null }>("/places", {
		method: "POST",
		body: { points },
	});

/** The sizes of `AREA_RADIUS_M` (`apps/web/lib/agent-films/rules.ts`), in metres. */
export const AREA_RADIUS_M = { small: 250, medium: 500, large: 1000 } as const;
export type AreaSize = keyof typeof AREA_RADIUS_M;

/** Where Google puts a typed name (phase448). */
export const locatePlace = (q: string) =>
	call<{ at: { lat: number; lng: number; label: string } | null }>(
		`/places/locate?q=${encodeURIComponent(q)}`,
	);

/** The community a name, a pin and a size describe, or null for a new place (phase448). */
export const placeFromArea = (area: {
	name: string;
	lat: number;
	lng: number;
	size: AreaSize;
}) =>
	call<{ place: (Place & { hasFilm: boolean }) | null }>("/places/area", {
		method: "POST",
		body: area,
	});

export const listFilms = () => call<{ films: FilmListItem[] }>("/films");

export const createFilm = (
	body:
		| { communityId: string }
		| {
				newPlace: { name: string; lat: number; lng: number; size?: AreaSize };
		  },
) =>
	call<{ filmId: string; created: boolean }>("/films", {
		method: "POST",
		body,
	});

export const getFilm = (id: string) =>
	call<{ film: FilmDetail }>(`/films/${id}`);

export const addMedia = (filmId: string, items: NewMedia[]) =>
	call<{ uploads: UploadTarget[] }>(`/films/${filmId}/media`, {
		method: "POST",
		body: { rightsConfirmed: true, items },
	});

export const markUploaded = (filmId: string, mediaIds: string[]) =>
	call<{ uploaded: number }>(`/films/${filmId}/media`, {
		method: "PATCH",
		body: { mediaIds },
	});

/**
 * Uploads left unfinished by an earlier launch (phase653): which of them did
 * arrive after all, and fresh targets for the rest.
 */
export const resumeMedia = (filmId: string, mediaIds: string[]) =>
	call<{ arrived: string[]; uploads: UploadTarget[] }>(
		`/films/${filmId}/media/resume`,
		{ method: "POST", body: { mediaIds } },
	);

/** Ask for a new version of a live Spotlight, with the material added since (phase446). */
export const remakeFilm = (filmId: string) =>
	call<{ film: FilmDetail }>(`/films/${filmId}/remake`, { method: "POST" });

export const submitFilm = (filmId: string) =>
	call<{ status: "submitted" }>(`/films/${filmId}/submit`, { method: "POST" });

/** Percho publishes a Spotlight it has made — the super admin only (phase555). */
export const publishFilm = (filmId: string) =>
	call<{ status: "live" }>(`/films/${filmId}/publish`, { method: "POST" });

/** What a failed call says to the agent. */
export function problem(r: { status: number; error: string }): string {
	if (r.status === 0)
		return "Couldn’t reach Percho. Check your connection and try again.";
	if (r.status === 401) return "Sign in again to continue.";
	if (r.error.startsWith("Add ") || r.error.startsWith("At least "))
		return r.error;
	if (r.error === "too_many_items")
		return "That’s more than one spotlight can hold. Pick fewer.";
	return "Something went wrong. Please try again.";
}

export const setFilmOptions = (filmId: string, options: Partial<FilmOptions>) =>
	call<{ film: FilmDetail }>(`/films/${filmId}`, {
		method: "PATCH",
		body: options,
	});

/** Switch a live Spotlight off or on (phase451). */
export const setFilmActive = (filmId: string, active: boolean) =>
	call<{ film: FilmDetail }>(`/films/${filmId}`, {
		method: "PATCH",
		body: { active },
	});

/** Delete a Spotlight with its material and its cuts, for good (phase451). */
export const deleteFilm = (filmId: string) =>
	call<{ deleted: true }>(`/films/${filmId}`, { method: "DELETE" });

/** Where to PUT the agent's photo, and the path to report back. */
export const startPhoto = () =>
	call<{ url: string; path: string }>("/photo", { method: "POST" });

export const finishPhoto = (path: string) =>
	call<{ agent: AgentCard }>("/photo", { method: "PATCH", body: { path } });

/** The link an agent shares: their Spotlight, their card under it. */
export function shareUrl(communitySlug: string, agentSlug: string): string {
	return `https://www.percho.co/watch/c/${encodeURIComponent(communitySlug)}?agent=${encodeURIComponent(agentSlug)}`;
}

/** Where to upload the two voice recordings (phase458). */
export const voiceSlots = () =>
	call<{
		sample: { url: string; path: string };
		consent: { url: string; path: string };
	}>("/voice/slots", { method: "POST" });

/** Make the agent's voice from the two uploaded recordings (phase458). */
export const createVoice = (samplePath: string, consentPath: string) =>
	call<{ agent: AgentCard }>("/voice", {
		method: "POST",
		body: { samplePath, consentPath },
	});

export const deleteVoice = () =>
	call<{ agent: AgentCard }>("/voice", { method: "DELETE" });

// ─── Community Picks (phase888) ──────────────────────────────────────────────
// An agent's list of filmed communities for one client, shared as one link.
// Shapes mirror `apps/web/lib/picks/server.ts`.

export type PickTile = {
	/** A city's own film is a pick too (phase916); absent from an older server — a community. */
	kind?: "community" | "city";
	id: string;
	slug: string;
	name: string;
	/** "Suwanee, GA" */
	place: string;
	cover: string;
	price: string | null;
	/** "1996 year built", "Top-rated schools" */
	facts: string[];
	/** What homes there sold between, as Search's tiles print it (phase1127); absent from an older server or a kept draft. */
	priceRange?: { lo: number; hi: number } | null;
	/** Active homes there that answer the list's conditions. */
	homes: number;
	homesAll: number;
	/** Where a community is, for the map it is picked on (phase1132); null for a city. */
	at?: { lat: number; lng: number } | null;
	/** Its tour (phase908), played on a look-up's result; absent from an older server. */
	film?: { url: string; poster: string } | null;
};

export type PickHome = {
	id: string;
	communityId: string;
	price: number | null;
	beds: number | null;
	baths: number | null;
	sqft: number | null;
	address: string | null;
	photo: string | null;
	mls: string | null;
	office: string | null;
	/** Its page on the site, `/v/fmls/<id>`; null for a home not from the feed, absent from an older server. */
	path?: string | null;
	listedAt: string;
};

export type PickListItem = {
	id: string;
	code: string;
	/** `https://www.percho.co/p/<code>` */
	url: string;
	clientName: string;
	title: string;
	/** What the client reads it in (phase1135); absent from an older server. */
	lang?: Lang;
	/** The saved picks it was sent from (phase900); absent from older lists. */
	savedName?: string | null;
	savedId?: string | null;
	communities: number;
	/** Cities picked (phase916); absent from an older server. */
	cities?: number;
	liked: number;
	/** Maybes, on a buyer's own page (phase1063); absent from an older server. */
	maybe?: number;
	passed: number;
	notes: number;
	watched: number;
	openedAt: string | null;
	/** Homes in budget the client has not been sent. */
	newHomes: number;
	/** Their ids: the Agent tab's count is of the ones not looked at (phase1168). */
	freshIds: string[];
	closed: boolean;
	/** Made but not yet shared (phase921); absent from an older server. */
	draft?: boolean;
	/** The conversation of the client it is for, once there is one (phase1137). */
	threadId?: string | null;
	createdAt: string;
	/** Each community in order: its cover, the client's answer, whether they looked. */
	marks?: PickMark[];
};

export type PickMark = {
	id: string;
	/** The place's name (phase1124); absent from an older server. */
	name?: string | null;
	cover: string | null;
	verdict: "like" | "pass" | null;
	/** The answer in full, a maybe too (phase1063); absent from an older server. */
	answer?: "like" | "maybe" | "pass" | null;
	seen: boolean;
};

export type PickReaction = {
	verdict: "like" | "pass" | null;
	/** The answer in full, a maybe too (phase1063); absent from an older server. */
	answer?: "like" | "maybe" | "pass" | null;
	/** Why a place was passed, in the page's words: "Too far". */
	passReason?: string | null;
	note: string | null;
	watchedAt: string | null;
	openedHomes: { id: string; address: string | null }[];
};

export type PickDetail = PickListItem & {
	note: string | null;
	/** The conditions the list was found by. */
	filters: FinderFilters;
	kind: FinderKind;
	/** "Why I picked it", per community id. */
	reasons?: Record<string, string>;
	watchNew: boolean;
	sentAt: string;
	places: (PickTile & { reaction: PickReaction | null })[];
	fresh: PickHome[];
	followers: number;
};

/** Picks the agent named and keeps, to send to other clients (phase893). */
export type SavedPicks = {
	id: string;
	name: string;
	filters: FinderFilters;
	kind: FinderKind;
	communityIds: string[];
	/** Cities (phase916); absent from an older server. */
	cityIds?: string[];
	reasons: Record<string, string>;
	/** Clients it has gone to. */
	sentTo: number;
	updatedAt: string;
};

export type PicksToSend = {
	saved: {
		id?: string;
		name: string;
		filters: FinderFilters;
		kind: FinderKind;
		communityIds: string[];
		cityIds: string[];
		reasons: Record<string, string>;
	};
	clients: {
		name: string;
		title?: string;
		note?: string;
		lang?: Lang;
		/** Their conversation, once there is one (phase1137). */
		threadId?: string;
	}[];
	watchNew: boolean;
	/** Made at Create picks, a draft until shared (phase921). */
	draft?: boolean;
};

/** The agent's clients, who waits first, and every list of theirs (phase1137). */
export const listClients = () =>
	call<{ clients: Client[]; picks: PickListItem[] }>("/clients");

/** One client: their messages, lists and answers in time, with the lists in full. */
export type ClientDetail = ClientPage & { picks: PickListItem[] };

/** `key` is a `Client.key` or any list of theirs. Reading marks their messages read. */
export const getClient = (key: string) => call<ClientDetail>(`/clients/${key}`);

/**
 * Words, a community or a home (phase1172). A client with no account can be
 * written to: it waits for them.
 */
export const sendToClient = (
	key: string,
	message: {
		id: string;
		body: string;
		communityId?: string;
		listingId?: string;
		media?: SentMedia[];
		/** The agent is telling the client themselves, by a link: no notice of ours (phase1179). */
		quiet?: boolean;
	},
) => call<ClientDetail>(`/clients/${key}`, { method: "POST", body: message });

/**
 * The homes offered first for a client: for sale where they put a heart, or,
 * with no heart yet (`liked` false), in every community of their lists.
 */
export const getClientHomes = (key: string) =>
	call<{ homes: MessageHome[]; liked: boolean }>(`/clients/${key}/homes`);

/**
 * Every home there is to send, each marked where this client's lists and
 * hearts are (phase1177): Homes filters and maps them on the phone.
 */
export const getHomesToSearch = (key: string) =>
	call<{ homes: ClientHome[] }>(`/clients/${key}/homes?all=1`);

/** The same for a conversation that is not with a client: no list and no heart to mark them by (phase1179). */
export const getAllHomes = () => call<{ homes: ClientHome[] }>("/homes");

export const actOnClient = (
	key: string,
	act:
		| { action: "block" | "unblock" }
		| { action: "report"; installId: string }
		/** The lists of the client `key` names are this person's too. */
		| { action: "join"; key: string },
) => call<ClientDetail>(`/clients/${key}`, { method: "PATCH", body: act });

export const previewPicks = (filters: FinderFilters, kind: FinderKind) =>
	call<{ places: PickTile[]; cities?: PickTile[]; title: string }>(
		"/picks/preview",
		{
			method: "POST",
			body: { filters, kind },
		},
	);

/** One list per client from the same picks, which are saved (phase893). */
export const sendPicks = (input: PicksToSend) =>
	call<{ saved: SavedPicks; picks: PickDetail[] }>("/picks", {
		method: "POST",
		body: input,
	});

/** One saved picks with its communities and the lists sent from it (phase902). */
export type SavedDetail = SavedPicks & {
	places: PickTile[];
	lists: PickListItem[];
};

export const getSavedPicks = (id: string) =>
	call<{ saved: SavedDetail }>(`/picks/saved/${id}`);

export const updateSavedPicks = (
	id: string,
	patch: Partial<{
		name: string;
		communityIds: string[];
		cityIds: string[];
		reasons: Record<string, string>;
	}>,
) =>
	call<{ saved: SavedDetail }>(`/picks/saved/${id}`, {
		method: "PATCH",
		body: patch,
	});

export const listSavedPicks = () =>
	call<{ saved: SavedPicks[] }>("/picks/saved");

export const deleteSavedPicks = (id: string) =>
	call<{ deleted: true }>(`/picks/saved/${id}`, { method: "DELETE" });

export const getPick = (id: string) =>
	call<{ pick: PickDetail }>(`/picks/${id}`);

export const updatePick = (
	id: string,
	patch: Partial<{
		clientName: string;
		title: string;
		note: string | null;
		communityIds: string[];
		cityIds: string[];
		watchNew: boolean;
		closed: boolean;
		/** It went out through the share sheet (phase921). */
		shared: true;
		/** Tell the client's phone, or their email (phase1137): it was sent in the app. */
		notify: true;
		reasons: Record<string, string>;
		lang: Lang;
	}>,
) =>
	call<{ pick: PickDetail }>(`/picks/${id}`, { method: "PATCH", body: patch });

export const deletePick = (id: string) =>
	call<{ deleted: true }>(`/picks/${id}`, { method: "DELETE" });

/**
 * The agent sent `sent` of the new homes and passed over `skipped`. `notify`
 * tells the client (phase1137): the homes were sent in the app.
 */
export const sendPickHomes = (
	id: string,
	sent: string[],
	skipped: string[],
	notify = false,
) =>
	call<{ pick: PickDetail }>(`/picks/${id}/send`, {
		method: "POST",
		body: { sent, skipped, ...(notify ? { notify } : {}) },
	});

/** Places' ids split as the server keeps them: cities apart from communities (phase916). */
export function splitPlaces(
	ids: readonly string[],
	tileOf: (id: string) => Pick<PickTile, "kind"> | undefined,
): { communityIds: string[]; cityIds: string[] } {
	const cityIds = ids.filter((id) => tileOf(id)?.kind === "city");
	return {
		communityIds: ids.filter((id) => !cityIds.includes(id)),
		cityIds,
	};
}

/** How many communities and cities those places are, for the picks' name (phase919). */
export function placeCounts(
	ids: readonly string[],
	tileOf: (id: string) => Pick<PickTile, "kind"> | undefined,
): { communities: number; cities: number } {
	const { communityIds, cityIds } = splitPlaces(ids, tileOf);
	return { communities: communityIds.length, cities: cityIds.length };
}
