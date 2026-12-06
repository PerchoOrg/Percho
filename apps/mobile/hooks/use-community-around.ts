/**
 * `useCommunityAround` — the places for the page after a community's film
 * (phase663), read once per card when `enabled` first turns true. A failed
 * read leaves the page with what it has; it is said, not swallowed. A city's
 * film ends on the same page (phase714): `scope` picks its endpoint.
 */
import { useEffect, useRef, useState } from "react";
import { cityAroundUrl, communityAroundUrl } from "../lib/api/base";
import { type Around, parseAround } from "../lib/community/around";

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
				const res = await fetch(
					scope === "city"
						? cityAroundUrl(idOrSlug)
						: communityAroundUrl(idOrSlug),
				);
				if (!res.ok) throw new Error(`around ${res.status}`);
				setAround(parseAround(await res.json()));
			} catch (err) {
				console.warn("[around] read failed", err);
			}
		})();
	}, [idOrSlug, enabled, scope]);
	return around;
}
