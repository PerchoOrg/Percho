/**
 * What a map needs on Android and not on iOS, in one place.
 *
 * Every `MapView` in the app spreads `androidMap`; every mark whose drawing
 * is fixed when it mounts takes `STATIC_MARK_TRACKS`. Both are nothing on
 * iOS: the object is empty and the constant is the `false` those marks have
 * always been given there.
 */
import { Platform } from "react-native";
import { QUIET_MAP_STYLE } from "../../theme/map-style";

const android = Platform.OS === "android";

/**
 * The map's own look. Google's default is busy where Apple's `mutedStandard`
 * is quiet (`theme/map-style.ts`), and a tapped mark brings up Google's
 * toolbar — "Get directions", "Open in Google Maps" — over the page's own
 * controls.
 */
export const androidMap = android
	? { customMapStyle: QUIET_MAP_STYLE, toolbarEnabled: false }
	: {};

/**
 * `tracksViewChanges` for a mark that never changes once it is drawn.
 *
 * On iOS that is `false`, and it has to be: a tracked mark is drawn again on
 * every frame there (`SchoolMarker` in `app/(tabs)/search.tsx` has the long
 * version). On Android `false` means the mark is photographed the moment its
 * outer view is laid out, before what is inside it is — a count's dot came
 * out with no number in it, a price chip with no price. And tracking costs
 * nothing like iOS's there: react-native-maps draws a tracked mark once more
 * for each change to it, 40 ms later, and then stops
 * (`MapMarker.updateCustomForTracking`).
 */
export const STATIC_MARK_TRACKS = android;
