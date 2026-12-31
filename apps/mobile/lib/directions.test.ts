import { beforeEach, describe, expect, it, vi } from "vitest";

const phone = vi.hoisted(() => ({
	Platform: { OS: "ios" },
	Linking: { openURL: vi.fn(() => Promise.resolve()) },
	ActionSheetIOS: { showActionSheetWithOptions: vi.fn() },
}));
vi.mock("react-native", () => phone);
vi.mock("./lang/alert", () => ({ say: (line: string) => line }));

import { appleMapsUrl, googleMapsUrl, openDirections } from "./directions";

const community = { name: "St. Ives & Co", lat: 34.0867, lng: -84.2279 };
const home = {
	name: "1430 Hillcrest Heights",
	address: "1430 Hillcrest Heights, Alpharetta, GA 30005",
};

describe("the links", () => {
	it("puts a community's name on its pin", () => {
		const url = new URL(appleMapsUrl(community));
		expect(url.searchParams.get("q")).toBe("St. Ives & Co");
		expect(url.searchParams.get("ll")).toBe("34.0867,-84.2279");
		expect(
			new URL(googleMapsUrl(community)).searchParams.get("destination"),
		).toBe("34.0867,-84.2279");
	});

	it("goes to a home by its address", () => {
		expect(new URL(appleMapsUrl(home)).searchParams.get("daddr")).toBe(
			home.address,
		);
		expect(new URL(googleMapsUrl(home)).searchParams.get("destination")).toBe(
			home.address,
		);
	});
});

describe("openDirections", () => {
	beforeEach(() => {
		phone.Platform.OS = "ios";
		phone.Linking.openURL.mockClear();
		phone.ActionSheetIOS.showActionSheetWithOptions.mockClear();
	});

	it("asks an iPhone which maps, and opens nothing on Cancel", () => {
		openDirections(home);
		const [sheet, pick] =
			phone.ActionSheetIOS.showActionSheetWithOptions.mock.calls[0] ?? [];
		expect(sheet).toMatchObject({
			title: "Directions to 1430 Hillcrest Heights",
			options: ["Apple Maps", "Google Maps", "Cancel"],
			cancelButtonIndex: 2,
		});
		pick(2);
		expect(phone.Linking.openURL).not.toHaveBeenCalled();
		pick(0);
		expect(phone.Linking.openURL).toHaveBeenLastCalledWith(appleMapsUrl(home));
		pick(1);
		expect(phone.Linking.openURL).toHaveBeenLastCalledWith(googleMapsUrl(home));
	});

	it("goes straight to Google Maps on Android", () => {
		phone.Platform.OS = "android";
		openDirections(community);
		expect(
			phone.ActionSheetIOS.showActionSheetWithOptions,
		).not.toHaveBeenCalled();
		expect(phone.Linking.openURL).toHaveBeenCalledWith(
			googleMapsUrl(community),
		);
	});
});
