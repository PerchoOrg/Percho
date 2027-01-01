/**
 * Which screens stay English in every language (phase1123): the agent's. A
 * client's page of picks is in the language its agent chose (phase1135) and
 * sets that itself; what is round it is English. A navigator's `screenLayout`,
 * so what these screens share with the buyer's — the page bar, a photo tile —
 * is English inside them too.
 */
import type { ReactElement } from "react";
import { InLanguage } from "./Text";

export function ScreenLanguage({
	route,
	children,
}: {
	route: { name: string };
	children: ReactElement;
}) {
	// "agent" and what is under it: `agents`, where a buyer finds one, is a
	// buyer's screen (phase1152).
	return /^(agent(\/|$)|picks)/.test(route.name) ? (
		<InLanguage lang="en">{children}</InLanguage>
	) : (
		children
	);
}
