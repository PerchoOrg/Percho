import { describe, expect, it } from "vitest";
import type { CommunityFilmDTO } from "./detail-dto";
import { filmCaption, listedFilms, playingFilm } from "./films";

const film = (id: string, extra: Partial<CommunityFilmDTO> = {}) => ({
	videoUrl: `https://v/${id}.m3u8`,
	posterUrl: `https://v/${id}.jpg`,
	...extra,
});
const by = {
	name: "Dana Cole",
	brokerage: "Keller Williams",
	phone: null,
	email: "dana@example.com",
	photoUrl: null,
};

describe("listedFilms", () => {
	it("lists nothing for a community with one film, or an older API", () => {
		expect(listedFilms({})).toEqual([]);
		expect(listedFilms({ films: [film("a")] })).toEqual([]);
	});

	it("keeps the server's order and drops an entry it cannot play", () => {
		const broken = { posterUrl: "x" } as unknown as CommunityFilmDTO;
		const films = listedFilms({ films: [film("a"), broken, film("b")] });
		expect(films.map((f) => f.videoUrl)).toEqual([
			"https://v/a.m3u8",
			"https://v/b.m3u8",
		]);
	});
});

describe("playingFilm", () => {
	const films = [film("a"), film("b"), film("c")];

	it("opens on the film the page's card plays", () => {
		expect(playingFilm(films, null, "https://v/b.m3u8")).toBe(films[1]);
	});

	it("plays the one tapped, and falls back to the first", () => {
		expect(playingFilm(films, "https://v/c.m3u8", "https://v/b.m3u8")).toBe(
			films[2],
		);
		expect(playingFilm(films, "https://v/gone.m3u8", undefined)).toBe(films[0]);
	});
});

describe("filmCaption", () => {
	it("names Percho, the agent, or neither", () => {
		expect(filmCaption(film("a"))).toEqual({ title: "Percho", sub: null });
		expect(filmCaption(film("b", { spotlight: true, by }))).toEqual({
			title: "Dana Cole",
			sub: "Keller Williams",
		});
		expect(filmCaption(film("c", { spotlight: true }))).toEqual({
			title: "Spotlight",
			sub: null,
		});
	});
});
