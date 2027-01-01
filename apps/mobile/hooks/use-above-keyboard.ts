/**
 * A box being written in, kept above the keyboard with all that belongs to it
 * (a note and its Save button): on Android since the note of a page of picks,
 * on the iPhone since phase1646, and for the agent's note in Send picks, where
 * the Continue bar stands on the keyboard.
 *
 * The page (`useKeyboardPage`) hands its `bringUp` to the box
 * (`useAboveKeyboard`), which asks for it when the keyboard is up and again as
 * the box grows a line. The page is in a `KeyboardAvoidingView`, or there is
 * nowhere to scroll to.
 */
import { useCallback, useEffect, useRef } from "react";
import {
	Keyboard,
	type NativeScrollEvent,
	type NativeSyntheticEvent,
	type ScrollView,
	type View,
} from "react-native";
import { NOTE_SETTLE_MS, noteUnderKeyboard } from "../lib/you/note-box";

/** Brings a box up to where nothing covers it; `keyboardTop` in the window. */
export type BringUp = (box: View, keyboardTop: number) => void;

export function useKeyboardPage() {
	const scroller = useRef<ScrollView | null>(null);
	const scrolledTo = useRef(0);
	const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
		scrolledTo.current = e.nativeEvent.contentOffset.y;
	}, []);
	const bringUp = useCallback<BringUp>((box, keyboardTop) => {
		const page = scroller.current;
		page?.getNativeScrollRef()?.measureInWindow((_px, py, _pw, ph) => {
			box.measureInWindow((_x, y, _w, h) => {
				const under = noteUnderKeyboard(y, h, Math.min(keyboardTop, py + ph));
				if (under > 0)
					page.scrollTo({ y: scrolledTo.current + under, animated: true });
			});
		});
	}, []);
	return { scroller, onScroll, bringUp };
}

/** `ref` and `onLayout` go on the box; `writing` while it has the keyboard. */
export function useAboveKeyboard(writing: boolean, bringUp: BringUp) {
	const box = useRef<View>(null);
	const keyboardTop = useRef<number | null>(null);
	const show = useCallback(() => {
		if (box.current && keyboardTop.current !== null)
			bringUp(box.current, keyboardTop.current);
	}, [bringUp]);
	useEffect(() => {
		if (!writing) return;
		let timer: ReturnType<typeof setTimeout> | undefined;
		const up = (screenY: number) => {
			keyboardTop.current = screenY;
			// Once the page has drawn itself above the keyboard.
			clearTimeout(timer);
			timer = setTimeout(show, NOTE_SETTLE_MS);
		};
		const shown = Keyboard.addListener("keyboardDidShow", (e) =>
			up(e.endCoordinates.screenY),
		);
		// Already up: a second note opened while the first was being written.
		const now = Keyboard.metrics();
		if (now) up(now.screenY);
		return () => {
			clearTimeout(timer);
			shown.remove();
			keyboardTop.current = null;
		};
	}, [writing, show]);
	return { ref: box, onLayout: show };
}
