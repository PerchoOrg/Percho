/**
 * Android: a box whose keyboard has gone is no longer being written in.
 *
 * The back key (or the keyboard's own ⌄) puts Android's keyboard away and
 * leaves the box focused. The screens go by focus — Search shows its answers
 * panel while its box has it, Send picks hides its Map button — so they stayed
 * as they were for typing, with nothing to type on, until something else took
 * the focus. iOS has no way to put the keyboard away that keeps the focus, so
 * this listens for nothing there.
 *
 * Once, at the app's root (`app/_layout.tsx`).
 */
import { useEffect } from "react";
import { Keyboard, Platform, TextInput } from "react-native";

export function useBlurWhenKeyboardHides(): void {
	useEffect(() => {
		if (Platform.OS !== "android") return;
		const sub = Keyboard.addListener("keyboardDidHide", () => {
			TextInput.State.currentlyFocusedInput()?.blur();
		});
		return () => sub.remove();
	}, []);
}
