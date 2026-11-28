import { describe, expect, it } from "vitest";
import {
	VIDEO_MAX_SECONDS,
	pointsOf,
	shape,
	takenFromExif,
	takenFromInfo,
} from "./material";

const here = { lat: 34.05, lng: -84.07, at: "2026-11-20T15:00:00.000Z" };
const nowhere = { lat: null, lng: null, at: null };

describe("shape", () => {
	it("describes a photo with where and when it was taken", () => {
		const s = shape(
			{
				uri: "file:///a.jpg",
				type: "image",
				mimeType: "image/jpeg",
				fileSize: 2_000_000,
				width: 4032,
				height: 3024,
			},
			here,
		);
		expect(s).toEqual({
			ok: true,
			uri: "file:///a.jpg",
			item: {
				kind: "photo",
				mime: "image/jpeg",
				bytes: 2_000_000,
				takenAt: here.at,
				lat: here.lat,
				lng: here.lng,
				width: 4032,
				height: 3024,
			},
		});
	});

	it("gives a video its length in seconds", () => {
		const s = shape(
			{
				uri: "file:///v.mov",
				type: "video",
				fileSize: 50_000_000,
				duration: 38_500,
				width: 1920,
				height: 1080,
			},
			nowhere,
		);
		expect(s.ok && s.item).toMatchObject({
			kind: "video",
			durationS: 38.5,
			lat: null,
		});
	});

	it("refuses what the server would refuse, in words", () => {
		const long = shape(
			{
				uri: "v",
				type: "video",
				fileSize: 1_000,
				duration: (VIDEO_MAX_SECONDS + 1) * 1000,
				width: 1,
				height: 1,
			},
			nowhere,
		);
		expect(long).toEqual({
			ok: false,
			reason: "Videos can be up to 5 minutes",
		});
		expect(
			shape(
				{
					uri: "p",
					type: "image",
					mimeType: "image/gif",
					fileSize: 10,
					width: 1,
					height: 1,
				},
				nowhere,
			).ok,
		).toBe(false);
		expect(
			shape(
				{ uri: "p", type: "image", fileSize: 0, width: 1, height: 1 },
				nowhere,
			),
		).toEqual({
			ok: false,
			reason: "Couldn’t read this file",
		});
	});
});

describe("pointsOf", () => {
	it("keeps only the located items", () => {
		expect(
			pointsOf([
				{ kind: "photo", bytes: 1, lat: 1, lng: 2 },
				{ kind: "photo", bytes: 1, lat: null, lng: null },
				{ kind: "video", bytes: 1, durationS: 3 },
			]),
		).toEqual([{ lat: 1, lng: 2 }]);
	});
});

describe("takenFromInfo", () => {
	it("parses the strings iOS sends", () => {
		expect(
			takenFromInfo({
				location: { latitude: "34.0311", longitude: "-84.1831" },
				creationTime: Date.UTC(2026, 10, 29, 15, 33),
			}),
		).toEqual({ lat: 34.0311, lng: -84.1831, at: "2026-11-29T15:33:00.000Z" });
	});

	it("takes numbers too", () => {
		expect(
			takenFromInfo({ location: { latitude: 34, longitude: -84 } }).lat,
		).toBe(34);
	});

	it("treats missing or nonsense coordinates as unlocated", () => {
		const none = { lat: null, lng: null, at: null };
		expect(takenFromInfo({ location: null })).toEqual(none);
		expect(takenFromInfo({})).toEqual(none);
		expect(
			takenFromInfo({ location: { latitude: "", longitude: "" } }),
		).toEqual(none);
		expect(
			takenFromInfo({ location: { latitude: "abc", longitude: "1" } }),
		).toEqual(none);
		expect(
			takenFromInfo({ location: { latitude: "0", longitude: "0" } }),
		).toEqual(none);
	});
});

describe("takenFromExif", () => {
	it("reads the iOS nested GPS block, west and south negative", () => {
		const t = takenFromExif({
			"{GPS}": {
				Latitude: 34.0311,
				LatitudeRef: "N",
				Longitude: 84.1831,
				LongitudeRef: "W",
			},
			"{Exif}": { DateTimeOriginal: "2026:11:29 10:33:00" },
		});
		expect(t.lat).toBe(34.0311);
		expect(t.lng).toBe(-84.1831);
		expect(t.at).not.toBeNull();
	});

	it("reads flat GPS keys", () => {
		const t = takenFromExif({
			GPSLatitude: 33.9,
			GPSLatitudeRef: "S",
			GPSLongitude: "151.2",
			GPSLongitudeRef: "E",
		});
		expect([t.lat, t.lng]).toEqual([-33.9, 151.2]);
	});

	it("is unlocated with no GPS", () => {
		expect(takenFromExif({ "{Exif}": {} })).toEqual({
			lat: null,
			lng: null,
			at: null,
		});
		expect(takenFromExif(null).lat).toBeNull();
	});
});
