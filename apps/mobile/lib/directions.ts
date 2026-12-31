/**
 * The way to a community or to a home, in the phone's own maps (phase1605;
 * owner, 2026-12-31: A and A on `/demos/directions-v1`). An iPhone is asked
 * which, Apple Maps or Google Maps; Android goes to Google Maps.
 *
 * It leaves the app, unlike every web page here (`open-link.ts`): a route is
 * driven by the maps app, and iOS puts "◀ Percho" at its top to come back.
 */
import { ActionSheetIOS, Linking, Platform } from "react-native";
import { say } from "./lang/alert";

/** A home is driven to by its address; a community, and a new home, by a point. */
export type Destination =
	| { name: string; address: string }
	| { name: string; lat: number; lng: number };

/**
 * A point's opens on a pin with the name, whose Directions is one tap
 * more: straight to the route, Apple Maps calls a bare point by its town —
 * "Alpharetta, GA 30005" for Windward — and a buyer reads the wrong place.
 */
export function appleMapsUrl(to: Destination): string {
	return "address" in to
		? `https://maps.apple.com/?daddr=${encodeURIComponent(to.address)}`
		: `https://maps.apple.com/?q=${encodeURIComponent(to.name)}&ll=${to.lat},${to.lng}`;
}

export function googleMapsUrl(to: Destination): string {
	const end = "address" in to ? to.address : `${to.lat},${to.lng}`;
	return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(end)}`;
}

/** "Directions to Windward" */
export const directionsLabel = (to: Destination) => `Directions to ${to.name}`;

export function openDirections(to: Destination): void {
	const open = (url: string) => void Linking.openURL(url).catch(() => {});
	if (Platform.OS !== "ios") {
		open(googleMapsUrl(to));
		return;
	}
	const urls = [appleMapsUrl(to), googleMapsUrl(to)];
	ActionSheetIOS.showActionSheetWithOptions(
		{
			title: say(directionsLabel(to)),
			options: ["Apple Maps", "Google Maps", say("Cancel")],
			cancelButtonIndex: urls.length,
		},
		(i) => {
			const url = urls[i];
			if (url) open(url);
		},
	);
}
