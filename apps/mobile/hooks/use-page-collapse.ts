/**
 * The page bar's collapse (phase915): hand `onScroll` to the screen's scroll
 * view and `onTitleLayout` to its `PageTitle`; `collapsed` tells `PageBar`
 * when to fade its small title in. See `lib/page-bar.ts`.
 */
import { useCallback, useState } from "react";
import type {
	LayoutChangeEvent,
	NativeScrollEvent,
	NativeSyntheticEvent,
} from "react-native";
import {
	DEFAULT_COLLAPSE_AT,
	collapseThreshold,
	isCollapsed,
} from "../lib/page-bar";

/** The scroll view's events often enough for the fade to follow the finger. */
export const COLLAPSE_SCROLL_THROTTLE = 16;

export function usePageCollapse(): {
	collapsed: boolean;
	onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
	onTitleLayout: (e: LayoutChangeEvent) => void;
} {
	const [threshold, setThreshold] = useState(DEFAULT_COLLAPSE_AT);
	const [collapsed, setCollapsed] = useState(false);
	const onScroll = useCallback(
		(e: NativeSyntheticEvent<NativeScrollEvent>) =>
			setCollapsed(isCollapsed(e.nativeEvent.contentOffset.y, threshold)),
		[threshold],
	);
	const onTitleLayout = useCallback(
		(e: LayoutChangeEvent) =>
			setThreshold(collapseThreshold(e.nativeEvent.layout)),
		[],
	);
	return { collapsed, onScroll, onTitleLayout };
}
