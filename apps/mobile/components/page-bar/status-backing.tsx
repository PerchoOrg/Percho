/**
 * The status bar over a place's page, on Android.
 *
 * A community's and a city's page open on a film that runs to the top of the
 * glass, then a green band with the name, then the white page — one scroll,
 * no bar of the app's own over it. Android draws the clock and the battery on
 * top of whatever that scroll has brought under them, in the one dark ink the
 * app sets at its root: dark on the film, and through the page's own lines
 * once it is scrolled.
 *
 * So while the film or the band is under the bar its marks are light, over a
 * thin shade that keeps them read on a bright sky; once the white page has
 * reached the bar, a strip of the page's white stands behind it and the marks
 * are dark again.
 *
 * iOS gets none of this: the hook answers with nothing to spread and nothing
 * to draw, so its pages are the ones they were.
 */
import { LinearGradient } from "expo-linear-gradient";
import { useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { type ReactNode, useRef, useState } from "react";
import {
	type LayoutChangeEvent,
	type NativeScrollEvent,
	type NativeSyntheticEvent,
	Platform,
	StyleSheet,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "../../theme/tokens";

/** How far below the bar the shade runs before it is gone. */
const SHADE_TAIL = 20;

interface StatusBacking {
	/** For the page's `ScrollView`. */
	scroll: {
		onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
		scrollEventThrottle?: number;
	};
	/** For the block the white page is in, a child of the scroll's content. */
	onBodyLayout?: (e: LayoutChangeEvent) => void;
	/** For the name band, the first thing in that block. */
	onBandLayout?: (e: LayoutChangeEvent) => void;
	/** Drawn over the scroll, under anything that covers the page. */
	backing: ReactNode;
}

const NOTHING: StatusBacking = { scroll: {}, backing: null };

function useAndroidStatusBacking(dark: boolean): StatusBacking {
	const insets = useSafeAreaInsets();
	const focused = useIsFocused();
	const bodyY = useRef(0);
	const bandEnd = useRef(0);
	const [onWhite, setOnWhite] = useState(false);

	const white = onWhite && !dark;
	return {
		scroll: {
			onScroll: (e) => {
				const whiteAt = bodyY.current + bandEnd.current;
				const now =
					whiteAt > 0 && e.nativeEvent.contentOffset.y + insets.top >= whiteAt;
				if (now !== onWhite) setOnWhite(now);
			},
			scrollEventThrottle: 16,
		},
		onBodyLayout: (e) => {
			bodyY.current = e.nativeEvent.layout.y;
		},
		onBandLayout: (e) => {
			bandEnd.current = e.nativeEvent.layout.y + e.nativeEvent.layout.height;
		},
		backing: (
			<>
				{/* Only the page on top says how the bar is drawn: one left under
				    another screen would go on saying it for that screen. */}
				{focused ? <StatusBar style={white ? "dark" : "light"} /> : null}
				{white ? (
					<View
						style={[styles.strip, styles.white, { height: insets.top }]}
						pointerEvents="none"
					/>
				) : (
					<LinearGradient
						colors={["rgba(0,0,0,0.38)", "rgba(0,0,0,0)"]}
						style={[styles.strip, { height: insets.top + SHADE_TAIL }]}
						pointerEvents="none"
					/>
				)}
			</>
		),
	};
}

/**
 * @param dark What is under the bar is dark wherever the scroll stands — the
 *   film opened to the whole screen, a photo being looked at.
 */
export const useStatusBacking: (dark: boolean) => StatusBacking =
	Platform.OS === "android" ? useAndroidStatusBacking : () => NOTHING;

const styles = StyleSheet.create({
	strip: {
		position: "absolute",
		top: 0,
		left: 0,
		right: 0,
	},
	white: { backgroundColor: colors.bg },
});
