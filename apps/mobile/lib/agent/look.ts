/**
 * A home or a place opened from where an agent chooses it (phase1676; owner,
 * 2027-01-01: 「选择之前应该能点击home看看」, 「这里点击直接去 Explore Page，不要去 Feed
 * 页面」, then of the communities 「这两个还是最好统一一下」; 「好」 on
 * `/demos/look-then-pick-v1`). One rule wherever an agent chooses: the
 * photograph and the words open its Explore page, the circle picks.
 *
 * The page it opens has Select or Remove at its foot (`PickFoot`). What the
 * button does stays with the screen that opened the page and is handed over
 * here: two such screens, for two clients, can lie in one stack.
 */
import { router } from "expo-router";
import { Keyboard } from "react-native";
import type { PickTile } from "./api";

export interface Choice {
	what: "home" | "community" | "city";
	id: string;
	/** It is picked already. */
	on: boolean;
	/** How many are picked at most, when that many are and this is not one of them. */
	full?: number | undefined;
	/** Picks it, or takes it out. */
	toggle: () => void;
}

let handed: Choice | null = null;

/** The choice handed to the page opened as `pick`; null on a page opened any other way. */
export const choiceFor = (pick: string | undefined): Choice | null =>
	pick !== undefined && handed?.id === pick ? handed : null;

/** Opens the home's own page. */
export function lookAtHome(
	id: string,
	choice: Omit<Choice, "what" | "id">,
): void {
	handed = { ...choice, what: "home", id };
	Keyboard.dismiss();
	router.push({ pathname: "/listing/[id]", params: { id, pick: id } });
}

/** Opens a community's Explore page, or a city's — not its card. */
export function lookAtPlace(
	{ id, slug, kind }: Pick<PickTile, "id" | "slug" | "kind">,
	choice: Omit<Choice, "what" | "id">,
): void {
	const what = kind === "city" ? "city" : "community";
	handed = { ...choice, what, id };
	Keyboard.dismiss();
	router.push({
		pathname: what === "city" ? "/city/[slug]" : "/community/[slug]",
		params: { slug, pick: id },
	});
}
