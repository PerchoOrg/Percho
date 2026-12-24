import { describe, expect, it } from "vitest";
import {
	PUSH_CHANNEL_ID,
	apnsEnvironment,
	foregroundNotice,
	foregroundPush,
	notificationHref,
} from "./rules";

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

describe("foregroundPush", () => {
	it("is a quiet banner on an iPhone, as it was", () => {
		expect(foregroundPush("ios")).toEqual({
			shouldShowBanner: true,
			shouldShowList: true,
			shouldPlaySound: false,
			shouldSetBadge: false,
		});
	});

	it("sounds on Android, where a silent notification gets no banner", () => {
		expect(foregroundPush("android")).toEqual({
			shouldShowBanner: true,
			shouldShowList: true,
			shouldPlaySound: true,
			shouldSetBadge: false,
		});
	});
});

describe("foregroundNotice", () => {
	/** The server's push as expo-notifications hands it over with the app open. */
	const push = {
		identifier: "0:1766500000000000%7031b2e6f9fd7ecd",
		trigger: { type: "push", remoteMessage: {} },
		content: {
			title: "Alex Morgan",
			body: "Are you free on Saturday?",
			data: {
				title: "Alex Morgan",
				message: "Are you free on Saturday?",
				channelId: "default",
				path: "/messages/0b6f3c1e-8d2a-4f7b-9c3e-1a2b3c4d5e6f",
			},
		},
	};

	it("is the same title, line and path, in the app's channel", () => {
		const notice = foregroundNotice(push);
		expect(notice).toEqual({
			identifier: "0:1766500000000000%7031b2e6f9fd7ecd",
			content: {
				title: "Alex Morgan",
				body: "Are you free on Saturday?",
				data: { path: "/messages/0b6f3c1e-8d2a-4f7b-9c3e-1a2b3c4d5e6f" },
			},
			trigger: { channelId: PUSH_CHANNEL_ID },
		});
		// A tap on it opens what the push was about.
		expect(notificationHref(notice?.content.data)).toEqual({
			pathname: "/messages/[id]",
			params: { id: "0b6f3c1e-8d2a-4f7b-9c3e-1a2b3c4d5e6f" },
		});
	});

	it("is null for the notice itself, so showing it does not show it again", () => {
		const notice = foregroundNotice(push);
		expect(
			foregroundNotice({
				identifier: notice?.identifier ?? "",
				// What expo-notifications says of one shown at once in a
				// channel: the channel, and no type.
				trigger: { channelId: "default" },
				content: { data: notice?.content.data },
			}),
		).toBeNull();
		expect(
			foregroundNotice({ ...push, trigger: null, content: push.content }),
		).toBeNull();
	});

	it("is null for a push with nothing to show, or not in the server's shape", () => {
		// One with a `notification` block: expo-notifications shows that itself.
		expect(
			foregroundNotice({
				...push,
				content: { data: { path: "/picks/k7pq2mzx9a" } },
			}),
		).toBeNull();
		expect(
			foregroundNotice({
				...push,
				content: { data: { title: "", message: "", path: "/picks/x" } },
			}),
		).toBeNull();
		expect(foregroundNotice({ ...push, content: {} })).toBeNull();
		expect(foregroundNotice({ ...push, content: { data: "x" } })).toBeNull();
	});

	it("keeps no path that is not a string", () => {
		expect(
			foregroundNotice({
				...push,
				content: { data: { title: "t", message: "b", path: 3 } },
			})?.content.data,
		).toEqual({});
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
		// The server's message of data alone, which expo-notifications drew:
		// the path beside what the notification was drawn from.
		expect(
			notificationHref({
				title: "Alex Morgan",
				message: "Are you free on Saturday?",
				channelId: "default",
				path: `/messages/${id}`,
			}),
		).toEqual({
			pathname: "/messages/[id]",
			params: { id },
		});
		// One with a `notification` block, which Firebase drew with the app
		// closed: the tap brings the launch intent's extras — the data among
		// Firebase's own keys.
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
