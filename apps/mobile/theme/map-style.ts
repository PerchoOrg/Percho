/**
 * How Google's map is drawn on Android: quiet, so the marks on it are what is
 * read.
 *
 * On iOS every map is Apple's `mutedStandard`, a prop Google's map ignores —
 * left alone it is its full palette with a shop's icon on every corner. This
 * is the nearest thing in Google's own terms: the colour taken down, shops
 * and transit stops off, and what a buyer steers by left on — road names and
 * numbers, towns, parks and water in their own colours.
 *
 * The ground is left as Google draws it, near white already. A colour of
 * our own on `landscape`, or on every `geometry` at once, comes out mid grey
 * from street zoom in: the renderer lays it over its own shading.
 *
 * A JSON style, handed to the map as it is made. NOT a Map ID: a styled Map
 * ID is cloud styling, and that is billed by the load.
 *
 * Plain data, no React Native: `components/map/android.ts` hands it to the
 * maps, on Android only.
 */
export const QUIET_MAP_STYLE: {
	featureType?: string;
	elementType?: string;
	stylers: Record<string, string | number>[];
}[] = [
	// Parks and water are how a buyer tells one side of town from another:
	// they keep a colour of their own, a quiet one.
	{
		featureType: "poi.park",
		elementType: "geometry",
		stylers: [{ color: "#d6e6cf" }],
	},
	{
		featureType: "water",
		elementType: "geometry",
		stylers: [{ color: "#c3d7e6" }],
	},
	// Roads keep Google's weights and lose its blue: the frame of the city
	// still reads at a glance, in grey.
	{
		featureType: "road",
		elementType: "geometry",
		stylers: [{ saturation: -100 }],
	},
	{
		featureType: "transit.line",
		elementType: "geometry",
		stylers: [{ saturation: -100 }],
	},
	// Names stay, in grey: roads, towns, parks.
	{ elementType: "labels.text.fill", stylers: [{ color: "#5c5c5c" }] },
	{ elementType: "labels.text.stroke", stylers: [{ color: "#ffffff" }] },
	{
		featureType: "administrative.locality",
		elementType: "labels.text.fill",
		stylers: [{ color: "#2b2b2b" }],
	},
	{
		featureType: "poi.park",
		elementType: "labels.text.fill",
		stylers: [{ color: "#4f7a56" }],
	},
	{
		featureType: "water",
		elementType: "labels.text.fill",
		stylers: [{ color: "#5b83a3" }],
	},
	// Shops, restaurants, petrol stations: none of them is what a place is.
	{ featureType: "poi.business", stylers: [{ visibility: "off" }] },
	// What is left of the places keeps its name and loses its pin.
	{
		featureType: "poi",
		elementType: "labels.icon",
		stylers: [{ visibility: "off" }],
	},
	{
		featureType: "transit",
		elementType: "labels.icon",
		stylers: [{ visibility: "off" }],
	},
	{ featureType: "transit.station", stylers: [{ visibility: "off" }] },
];
