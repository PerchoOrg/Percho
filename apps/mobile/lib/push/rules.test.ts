import { describe, expect, it } from "vitest";
import { PUSH_CHANNEL_ID, apnsEnvironment, notificationHref } from "./rules";

describe("apnsEnvironment", () => {
	it("is sandbox only for a development-signed build", () => {
		expect(apnsEnvironment("development")).toBe("sandbox");
		expect(apnsEnvironment("production")).toBe("production");
		// TestFlight and the App Store carry no profile.
		expect(apnsEnvironment(null)).toBe("production");
		expect(apnsEnvironment(undefined)).toBe("production");
	});
});

describe("PUSH_CHANNEL_ID", () => {
	it("is the channel the server names in every Android push", () => {
		// `FCM_CHANNEL_ID` in apps/web/lib/push/fcm-payload.ts, pinned there by
		// fcm-payload.test.ts: change one and the other test says so.
		expect(PUSH_CHANNEL_ID).toBe("default");
	});
});

describe("notificationHref", () => {
	it("opens the agent's send screen for a list", () => {
		expect(
			notificationHref({
				path: "/agent/picks/send?id=0b6f3c1e-8d2a-4f7b-9c3e-1a2b3c4d5e6f",
			}),
		).toEqual({
			pathname: "/agent/picks/send",
			params: { id: "0b6f3c1e-8d2a-4f7b-9c3e-1a2b3c4d5e6f" },
		});
	});

	it("opens a buyer's picks by code", () => {
		expect(notificationHref({ path: "/picks/k7pq2mzx9a" })).toEqual({
			pathname: "/picks/[code]",
			params: { code: "k7pq2mzx9a" },
		});
	});

	it("opens the list itself when a client has sent their shortlist", () => {
		expect(
			notificationHref({
				path: "/agent/picks/0b6f3c1e-8d2a-4f7b-9c3e-1a2b3c4d5e6f",
			}),
		).toEqual({
			pathname: "/agent/picks/[id]",
			params: { id: "0b6f3c1e-8d2a-4f7b-9c3e-1a2b3c4d5e6f" },
		});
	});

	it("opens a message's conversation on either side", () => {
		const id = "0b6f3c1e-8d2a-4f7b-9c3e-1a2b3c4d5e6f";
		expect(notificationHref({ path: `/messages/${id}` })).toEqual({
			pathname: "/messages/[id]",
			params: { id },
		});
		expect(notificationHref({ path: `/agent/clients/${id}` })).toEqual({
			pathname: "/agent/clients/[id]",
			params: { id },
		});
	});

	it("reads an Android push as it reads an iPhone's, whoever drew it", () => {
		const id = "0b6f3c1e-8d2a-4f7b-9c3e-1a2b3c4d5e6f";
		// The app was open: expo-notifications drew it and hands over FCM's
		// `data` alone.
		expect(notificationHref({ path: `/messages/${id}` })).toEqual({
			pathname: "/messages/[id]",
			params: { id },
		});
		// The app was closed: Android drew it, and the tap brings the launch
		// intent's extras — the data among Firebase's own keys.
		expect(
			notificationHref({
				path: "/picks/k7pq2mzx9a",
				"google.message_id": "0:1766500000000000%7031b2e6f9fd7ecd",
				"google.sent_time": 1766500000000,
				"google.ttl": 2419200,
				"google.original_priority": "high",
				"google.delivered_priority": "high",
				"google.product_id": 111881503,
				"gcm.n.analytics_data": { "google.c.a.e": "1" },
				from: "188846054900",
				collapse_key: "co.percho.app",
			}),
		).toEqual({ pathname: "/picks/[code]", params: { code: "k7pq2mzx9a" } });
	});

	it("opens nothing for an Android push that carries no path of ours", () => {
		for (const data of [
			// Sent from the Firebase console: no data at all.
			{ "google.message_id": "0:1%2", from: "188846054900" },
			{ path: "/account", "google.message_id": "0:1%2" },
		]) {
			expect(notificationHref(data)).toBeNull();
		}
	});

	it("opens nothing for anything else", () => {
		for (const data of [
			null,
			undefined,
			"x",
			{},
			{ path: 3 },
			{ path: "/account" },
			{ path: "https://evil.example/picks/abc" },
			{ path: "/picks/abc/../../account" },
			{ path: "/agent/picks/send?id=a&next=/account" },
		]) {
			expect(notificationHref(data)).toBeNull();
		}
	});
});
