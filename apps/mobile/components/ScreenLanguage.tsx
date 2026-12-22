/**
 * Which screens stay English in every language (phase1123): the agent's, and a
 * client's page of picks (owner, 2026-12-19, of those pages: 「不要中文 全英文
 * 就好」). A navigator's `screenLayout`, so what these screens share with the
 * buyer's — the page bar, a photo tile — is English inside them too.
 */
import type { ReactElement } from "react";
import { InEnglish } from "./Text";

export function ScreenLanguage({
	route,
	children,
}: {
	route: { name: string };
	children: ReactElement;
}) {
	return /^(agent|picks|lookup\/index)/.test(route.name) ? (
		<InEnglish>{children}</InEnglish>
	) : (
		children
	);
}
