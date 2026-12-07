/**
 * `useCommunityAround` — the places for the page after a community's film
 * (phase663), read once per card when `enabled` first turns true. A failed
 * read leaves the page with what it has; it is said, not swallowed. A city's
 * film ends on the same page (phase714): `scope` picks its endpoint. Read
 * through the JSON cache, so the deck's read ahead (phase778) is used.
 */
import { useEffect, useRef, useState } from "react";
import { cityAroundUrl, communityAroundUrl } from "../lib/api/base";
import { type Around, parseAround } from "../lib/community/around";
import { loadJson } from "../lib/net/json-cache";

export function useCommunityAround(
	idOrSlug: string,
	enabled: boolean,
	scope: "community" | "city" = "community",
): Around | null {
	const [around, setAround] = useState<Around | null>(null);
	const asked = useRef(false);
	useEffect(() => {
		if (!enabled || asked.current) return;
		asked.current = true;
		(async () => {
			try {
				const json = await loadJson<unknown>(
					scope === "city"
						? cityAroundUrl(idOrSlug)
						: communityAroundUrl(idOrSlug),
				);
				setAround(parseAround(json));
			} catch (err) {
				console.warn("[around] read failed", err);
			}
		})();
	}, [idOrSlug, enabled, scope]);
	return around;
}
