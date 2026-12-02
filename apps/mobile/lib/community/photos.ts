/**
 * A community's Photos wall (phase572): every photo of the place as a still —
 * the film's own first, then the ones it left out. The server chooses and
 * orders them (`apps/web/lib/communities/photos.ts`); this groups them by the
 * place they show, which is how the wall prints a name and a distance once
 * for a row of photos instead of under each.
 */
import type { CommunityDetailDTO, CommunityPhotoDTO } from "./detail-dto";

/**
 * The photos to show. The page is cast from JSON, not parsed, so an entry
 * without its two URLs is dropped here rather than drawn as a blank tile.
 */
export function wallPhotos(
	data: Pick<CommunityDetailDTO, "photos">,
): CommunityPhotoDTO[] {
	return (Array.isArray(data.photos) ? data.photos : []).filter(
		(p) =>
			typeof p?.id === "string" &&
			typeof p.url === "string" &&
			p.url !== "" &&
			typeof p.thumbUrl === "string" &&
			p.thumbUrl !== "",
	);
}

export interface PhotoSection {
	key: string;
	/** The place; empty for photos nobody could name. */
	name: string;
	distance?: string;
	/** Indices into the wall's photos, in the wall's order. */
	indices: number[];
}

/**
 * One section per place, in the order the wall first reaches each. A place
 * the film returns to later keeps its one section. Unnamed photos share one.
 */
export function photoSections(
	photos: readonly CommunityPhotoDTO[],
): PhotoSection[] {
	const sections: PhotoSection[] = [];
	const byKey = new Map<string, PhotoSection>();
	photos.forEach((photo, i) => {
		const name = (photo.name ?? "").trim();
		const key = `${name}|${photo.distance ?? ""}`;
		let section = byKey.get(key);
		if (!section) {
			section = {
				key,
				name,
				...(photo.distance ? { distance: photo.distance } : {}),
				indices: [],
			};
			byKey.set(key, section);
			sections.push(section);
		}
		section.indices.push(i);
	});
	return sections;
}

/** "Vickery Pool · 0 mi" — what the viewer prints under a photo. */
export function photoCaption(
	photo: Pick<CommunityPhotoDTO, "name" | "distance">,
): string {
	return [(photo.name ?? "").trim(), photo.distance ?? ""]
		.filter(Boolean)
		.join(" · ");
}
