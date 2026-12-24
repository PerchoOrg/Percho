/**
 * A mark's photograph on Android. iOS draws an `Image` and never comes here.
 *
 * An `Image` loads nothing until it is in a window, and a mark's views are in
 * none: react-native-maps (1.27.2) keeps them in a group of its own that it
 * adds to the map for exactly this, and Google's map view throws that group
 * out as it is created (`MapView.prepareAttacherView`, then `onCreate`'s
 * `removeAllViews`). So on a map's first showing every photo ring stayed
 * empty; the group is only put back once the map has left the screen and
 * returned.
 *
 * react-native-svg's image asks for its file when it is DRAWN, window or
 * not, so that is what draws the photo here. `onLoad` is where the caller has
 * the mark drawn again (`Marker.redraw`): the mark was photographed before
 * the file came.
 *
 * It decodes the whole file, where `Image` decodes one the size of the ring:
 * hand it a small copy. A mark photographed again after its file has left
 * memory shows its ground until the file is back — the load is reported
 * again, and the mark drawn again.
 *
 * A file that fails says nothing. On a phone whose photo memory is full at
 * that moment (a place's page, with its wall of photos, still open under the
 * map) every decode fails, so a mark with no photo yet is drawn again twice,
 * 3 and 9 seconds on: each drawing asks for the file once more.
 *
 * With the group mended in react-native-maps this file can go.
 */
import { useEffect, useRef, useState } from "react";
import Svg, { Image } from "react-native-svg";

/** A mark still without its photo is drawn again after this long, then twice this. */
const RETRY_MS = 3000;
const RETRIES = 2;

export function MarkPhoto({
	uri,
	size,
	redraw,
	onLoad,
}: {
	uri: string;
	/** The side of the square it fills; its ring clips it round. */
	size: number;
	/** Has the mark photographed again (`Marker.redraw`). */
	redraw: () => void;
	onLoad?: () => void;
}) {
	const loaded = useRef(false);
	const again = useRef(redraw);
	again.current = redraw;
	const [tries, setTries] = useState(0);
	useEffect(() => {
		if (tries >= RETRIES) return;
		const timer = setTimeout(
			() => {
				if (loaded.current) return;
				again.current();
				setTries(tries + 1);
			},
			RETRY_MS * (tries + 1),
		);
		return () => clearTimeout(timer);
	}, [tries]);
	return (
		<Svg width={size} height={size}>
			<Image
				href={{ uri }}
				width={size}
				height={size}
				preserveAspectRatio="xMidYMid slice"
				onLoad={() => {
					loaded.current = true;
					onLoad?.();
					redraw();
				}}
			/>
		</Svg>
	);
}
