/**
 * useCardDrawer — the feed's one drawer (phase1326): where it stands, the
 * finger that moves it, and what the cards read to draw themselves with it.
 * The rules are `lib/gesture/drawer.ts`'s.
 *
 * One for the deck, not one a card: a page turned with the drawer open lands
 * on the next card's page (`turned`), so the state outlives the card.
 *
 * The page is scrolled by this pan too, not by a scroller of its own. Opening,
 * the frame growing and the page running are one movement of one finger, and
 * a list inside a sheet inside a deck would have to hand that finger over
 * twice on the way.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Gesture, type GestureType } from "react-native-gesture-handler";
import {
	type SharedValue,
	cancelAnimation,
	runOnJS,
	runOnUI,
	useAnimatedReaction,
	useSharedValue,
	withDecay,
	withSpring,
} from "react-native-reanimated";
import {
	type DrawerShape,
	drawerEnd,
	drawerPull,
	drawerRest,
	drawerShape,
	filmEdge,
} from "../lib/gesture/drawer";
import type { PageStep } from "../lib/gesture/page-layer";

/** No overshoot: the film's edge would dip under its strip and come back. */
const SPRING = {
	damping: 30,
	mass: 1,
	stiffness: 260,
	overshootClamping: true,
} as const;
/** Clear of the deck's own sideways pan, which starts at 10. */
const ACTIVE_OFFSET_Y = 12;
const FAIL_OFFSET_X = 14;

export interface CardDrawer {
	/** Where it stands (`lib/gesture/drawer.ts`). */
	s: SharedValue<number>;
	shape: DrawerShape;
	/** More than half open, as React knows it. */
	open: boolean;
	setOpen: (open: boolean) => void;
	pan: GestureType;
	/**
	 * A finger is on a row of the page that scrolls sideways by itself: the
	 * deck leaves the touch alone. Written by the row (`SidewaysRow`).
	 */
	inRow: SharedValue<boolean>;
	/** The card in front shows the page after its film, whose list scrolls. */
	afterFilm: SharedValue<boolean>;
	/** The height of the page in front, once it is laid out. */
	setContent: (height: number) => void;
	/** The page has turned: called in the frame the drag is taken back. */
	turned: (step: PageStep) => void;
}

export function useCardDrawer({
	front,
	cardHeight,
	rise,
	on,
	beforeOn,
	afterOn,
	onOpened,
}: {
	/** The card in front, by its key in the deck. */
	front: string | undefined;
	cardHeight: number;
	/** How far the card may grow over what stands above it. */
	rise: number;
	/** The card in front has a page; the ones either side of it have. */
	on: boolean;
	beforeOn: boolean;
	afterOn: boolean;
	/** It came to rest open, from shut. */
	onOpened: () => void;
}): CardDrawer {
	const shape = useMemo(
		() => drawerShape(cardHeight, rise),
		[cardHeight, rise],
	);
	const s = useSharedValue(0);
	const max = useSharedValue(shape.reach);
	const inRow = useSharedValue(false);
	const afterFilm = useSharedValue(false);
	const neighbours = useSharedValue({ before: beforeOn, after: afterOn });
	useEffect(() => {
		neighbours.value = { before: beforeOn, after: afterOn };
	}, [beforeOn, afterOn, neighbours]);

	const [open, setOpenState] = useState(false);
	const { reach } = shape;
	useAnimatedReaction(
		() => s.value > 0 && s.value > reach / 2,
		(now, was) => {
			if (now !== was) runOnJS(setOpenState)(now);
		},
		[reach],
	);

	const opened = useRef(onOpened);
	opened.current = onOpened;
	const restedOpen = useRef(false);
	const onRest = useCallback((isOpen: boolean) => {
		if (isOpen && !restedOpen.current) opened.current();
		restedOpen.current = isOpen;
	}, []);

	const settle = useCallback(
		(isOpen: boolean, velocity: number) => {
			"worklet";
			s.value = withSpring(
				isOpen ? reach : 0,
				{ ...SPRING, velocity },
				(finished) => {
					if (finished) runOnJS(onRest)(isOpen);
				},
			);
		},
		[s, reach, onRest],
	);
	const setOpen = useCallback(
		(isOpen: boolean) => {
			runOnUI(() => {
				"worklet";
				settle(isOpen, 0);
			})();
		},
		[settle],
	);

	/*
	 * A card that came to the front some other way than by a turn — a shared
	 * link's, a deck dealt again — is shown as itself: its film, whole. A turn
	 * says so first (`turned`), so the two are told apart by the key it names.
	 */
	const turning = useRef(false);
	const onTurned = useCallback(() => {
		turning.current = true;
	}, []);
	// biome-ignore lint/correctness/useExhaustiveDependencies: another card in front is the trigger
	useEffect(() => {
		const byTurn = turning.current;
		turning.current = false;
		if (byTurn) return;
		s.value = 0;
		onRest(false);
	}, [front]);
	// The screen was measured anew.
	useEffect(() => {
		if (restedOpen.current) s.value = reach;
	}, [reach, s]);

	const content = useRef(0);
	const setContent = useCallback(
		(height: number) => {
			content.current = height;
			max.value = drawerEnd(shape, cardHeight, height);
		},
		[shape, cardHeight, max],
	);
	useEffect(() => {
		max.value = drawerEnd(shape, cardHeight, content.current);
	}, [shape, cardHeight, max]);

	const turned = useCallback(
		(step: PageStep) => {
			"worklet";
			runOnJS(onTurned)();
			if (s.value <= 0) return;
			const next =
				step === 1 ? neighbours.value.after : neighbours.value.before;
			s.value = next ? reach : 0;
			if (!next) runOnJS(onRest)(false);
		},
		[s, reach, neighbours, onRest, onTurned],
	);

	const from = useSharedValue(0);
	const origin = useSharedValue(0);
	const pan = useMemo(
		() =>
			Gesture.Pan()
				.enabled(on && reach > 0)
				.activeOffsetY([-ACTIVE_OFFSET_Y, ACTIVE_OFFSET_Y])
				.failOffsetX([-FAIL_OFFSET_X, FAIL_OFFSET_X])
				.onTouchesDown((e, manager) => {
					const y = e.allTouches[0]?.y ?? 0;
					// The page after the film has a list of its own up there; the
					// strip under it still opens the drawer.
					if (afterFilm.value && s.value < 1 && y < filmEdge(0, shape)) {
						manager.fail();
						return;
					}
					// A page still running stops under the finger.
					if (s.value > reach) cancelAnimation(s);
				})
				.onStart((e) => {
					from.value = s.value;
					// Not travelled again: the points that told up from sideways.
					origin.value = e.translationY;
				})
				.onUpdate((e) => {
					s.value = drawerPull(
						from.value,
						origin.value - e.translationY,
						reach,
						max.value,
					);
				})
				.onEnd((e) => {
					const velocity = -e.velocityY;
					const rest = drawerRest(
						from.value,
						s.value,
						velocity,
						reach,
						max.value,
					);
					if (rest === "coast") {
						s.value = withDecay({ velocity, clamp: [reach, max.value] });
						runOnJS(onRest)(true);
					} else if (rest === "end") {
						s.value = withSpring(max.value, SPRING);
					} else {
						settle(rest === "open", velocity);
					}
				}),
		[on, reach, shape, s, max, afterFilm, from, origin, settle, onRest],
	);

	return useMemo(
		() => ({
			s,
			shape,
			open,
			setOpen,
			pan,
			inRow,
			afterFilm,
			setContent,
			turned,
		}),
		[s, shape, open, setOpen, pan, inRow, afterFilm, setContent, turned],
	);
}
