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
 * It decodes the whole file, where `Image` decodes one the size of the ring.
 * A mark photographed again after its file has left memory shows its ground
 * until the file is back — `onLoad` comes again, and so does the redraw.
 * With the group mended in react-native-maps this file can go.
 */
import Svg, { Image } from "react-native-svg";

export function MarkPhoto({
	uri,
	size,
	onLoad,
}: {
	uri: string;
	/** The side of the square it fills; its ring clips it round. */
	size: number;
	onLoad: () => void;
}) {
	return (
		<Svg width={size} height={size}>
			<Image
				href={{ uri }}
				width={size}
				height={size}
				preserveAspectRatio="xMidYMid slice"
				onLoad={onLoad}
			/>
		</Svg>
	);
}
