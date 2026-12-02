import { describe, expect, it } from "vitest";
import type { CommunityPhotoDTO } from "./detail-dto";
import { photoCaption, wallPhotos } from "./photos";

const photo = (
	id: string,
	name: string,
	distance?: string,
): CommunityPhotoDTO => ({
	id,
	url: `https://x/${id}.jpg`,
	thumbUrl: `https://x/${id}-t.jpg`,
	name,
	...(distance ? { distance } : {}),
});

describe("wallPhotos", () => {
	it("is empty on an older API and drops entries without their URLs", () => {
		expect(wallPhotos({})).toEqual([]);
		const ok = photo("a", "Pool", "0 mi");
		const broken = { ...photo("b", "Pool"), thumbUrl: "" };
		expect(wallPhotos({ photos: [ok, broken] })).toEqual([ok]);
	});
});

describe("photoCaption", () => {
	it("joins the place and its distance, and stands without either", () => {
		expect(photoCaption(photo("a", "Pool", "0 mi"))).toBe("Pool · 0 mi");
		expect(photoCaption(photo("a", "Pool"))).toBe("Pool");
		expect(photoCaption(photo("a", ""))).toBe("");
	});
});
