/**
 * Android's back key for what is drawn over a page (phase1229): a viewer, a
 * sheet, a step of a flow. The key knows only routes, so without this it
 * leaves the page under them. While `active`, it runs `onBack` and nothing
 * else. iOS has no such key and this does nothing there.
 */
import { useEffect, useRef } from "react";
import { BackHandler } from "react-native";

export function useBackKey(active: boolean, onBack: () => void): void {
	const latest = useRef(onBack);
	latest.current = onBack;
	useEffect(() => {
		if (!active) return;
		const sub = BackHandler.addEventListener("hardwareBackPress", () => {
			latest.current();
			return true;
		});
		return () => sub.remove();
	}, [active]);
}
