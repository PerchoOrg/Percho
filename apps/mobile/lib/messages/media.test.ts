import { describe, expect, it } from "vitest";
import {
	aloneHeight,
	lengthWords,
	localMedia,
	refusalWords,
	shapeAsset,
} from "./media";

describe("shapeAsset", () => {
	it("takes a photo as a JPEG, a screenshot as the PNG it is", () => {
		expect(
			shapeAsset({
				uri: "file:///a.jpg",
				type: "image",
				width: 3024,
				height: 4032,
			}),
		).toEqual({
			uri: "file:///a.jpg",
			kind: "photo",
			mime: "image/jpeg",
			width: 3024,
			height: 4032,
			seconds: null,
		});
		expect(
			shapeAsset({
				uri: "file:///b.png",
				type: "image",
				mimeType: "image/png",
			}),
		).toMatchObject({ kind: "photo", mime: "image/png", width: null });
	});

	it("takes a video of up to a minute, with its length in seconds", () => {
		expect(
			shapeAsset({ uri: "file:///c.mov", type: "video", duration: 42_400 }),
		).toMatchObject({ kind: "video", mime: "video/quicktime", seconds: 42.4 });
		expect(
			shapeAsset({ uri: "file:///c.mov", type: "video", duration: 60_300 }),
		).toMatchObject({ kind: "video", seconds: 60 });
	});

	it("leaves out a longer video and a file over the limit", () => {
		expect(
			shapeAsset({ uri: "file:///d.mov", type: "video", duration: 75_000 }),
		).toBe("long");
		expect(
			shapeAsset({
				uri: "file:///e.jpg",
				type: "image",
				fileSize: 60 * 1024 * 1024,
			}),
		).toBe("large");
	});
});

describe("what is said and drawn", () => {
	it("says why a file was left out", () => {
		expect(refusalWords([])).toBeNull();
		expect(refusalWords(["large", "long"])).toBe(
			"A video can be up to a minute long.",
		);
		expect(refusalWords(["large"])).toBe("That file is too large to send.");
	});

	it("draws the chosen files from the phone while they go", () => {
		expect(
			localMedia([
				{
					uri: "file:///a.jpg",
					kind: "photo",
					mime: "image/jpeg",
					width: 10,
					height: 20,
					seconds: null,
				},
			]),
		).toEqual([
			{
				kind: "photo",
				url: "file:///a.jpg",
				width: 10,
				height: 20,
				seconds: null,
			},
		]);
	});
});

describe("how they are drawn", () => {
	it("keeps a picture alone at its shape, between a wide strip and a tall card", () => {
		expect(aloneHeight({ width: 4032, height: 3024 })).toBe(177);
		expect(aloneHeight({ width: 3024, height: 4032 })).toBe(314);
		expect(aloneHeight({ width: 4000, height: 1000 })).toBe(132);
		expect(aloneHeight({ width: null, height: null })).toBe(177);
	});
	it("writes a video's length as a player does", () => {
		expect(lengthWords(42.4)).toBe("0:42");
		expect(lengthWords(60)).toBe("1:00");
	});
});
