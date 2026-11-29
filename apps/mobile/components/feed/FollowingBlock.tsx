/**
 * One card's place block, shown as much as its card is in front (phase476).
 *
 * The feed stacks the block of the card in front with those of its
 * neighbours; each reads where the deck is (`PagerHandle.follow`) and fades
 * and slides with its card — so the place line, Map and figures move with the
 * drag and land with the card, instead of changing a beat after the turn has
 * settled.
 *
 * The block of the card in front holds the space; the others lie over it and
 * take no touches.
 */
import type { ReactNode } from "react";
import { StyleSheet } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { followLook } from "../../lib/gesture/follow";
import type { DeckFollow } from "../SwipeStack";

export function FollowingBlock({
	cardKey,
	follow,
	inFront,
	children,
}: {
	/** Its card's key in the stack (`keyExtractor`). */
	cardKey: string;
	follow: DeckFollow | null;
	/** The card in front as React last drew it: holds the space, takes touches. */
	inFront: boolean;
	children: ReactNode;
}) {
	/*
	 * Found by key, in the stack's UI numbering (phase477): a card keeps its UI
	 * index while it is mounted, so the commit that takes a hidden card out
	 * changes nothing this reads. A card the stack has not placed yet — a
	 * neighbour that has just come into range — is shown only if it is the one
	 * in front.
	 */
	const style = useAnimatedStyle(() => {
		const ui = follow === null ? undefined : follow.uiIndexOf.value[cardKey];
		if (follow === null || ui === undefined) {
			return { opacity: inFront ? 1 : 0, transform: [{ translateX: 0 }] };
		}
		const look = followLook(follow.at.value - ui);
		return {
			opacity: look.opacity,
			transform: [{ translateX: look.translateX }],
		};
	});
	return (
		<Animated.View
			pointerEvents={inFront ? "box-none" : "none"}
			style={[inFront ? null : StyleSheet.absoluteFill, style]}
		>
			{children}
		</Animated.View>
	);
}
