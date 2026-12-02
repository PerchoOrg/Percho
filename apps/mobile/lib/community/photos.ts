/**
 * A community's photos as stills (phase572): the film's own first, then the
 * ones it left out. The server chooses and orders them
 * (`apps/web/lib/communities/photos.ts`); the Explore page's hero pages
 * through them behind its Video / Photos switch (phase573).
 */
import type { CommunityDetailDTO, CommunityPhotoDTO } from "./detail-dto";

/**
 * The photos to show. The page is cast from JSON, not parsed, so an entry
 * without its two URLs is dropped here rather than drawn as a blank tile.
 */
export function wallPhotos(data: {
	photos?: CommunityDetailDTO["photos"];
}): CommunityPhotoDTO[] {
	return (Array.isArray(data.photos) ? data.photos : []).filter(
		(p) =>
			typeof p?.id === "string" &&
			typeof p.url === "string" &&
			p.url !== "" &&
			typeof p.thumbUrl === "string" &&
			p.thumbUrl !== "",
	);
}

/** "Vickery Pool · 0 mi" — what the viewer prints under a photo. */
export function photoCaption(
	photo: Pick<CommunityPhotoDTO, "name" | "distance">,
): string {
	return [(photo.name ?? "").trim(), photo.distance ?? ""]
		.filter(Boolean)
		.join(" · ");
}
