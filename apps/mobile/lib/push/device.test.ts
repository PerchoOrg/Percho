import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The phone, stood in for: which system it is, what it answers about
 * notifications, and whether its build can give a push token. Every call to
 * the notifications module is noted in `calls`, in order.
 */
const phone = vi.hoisted(() => ({
	os: "android" as string,
	granted: false,
	canAskAgain: true,
	/** Whether the system ever put the question. */
	status: "undetermined" as string,
	/** What the person answers to "Allow notifications?". */
	allows: true,
	/** null: a build made without Firebase, where the token cannot be read. */
	token: "fid-0123456789:APA91b-token" as string | null,
	session: "session-jwt" as string | null,
	calls: [] as string[],
	channel: null as { id: string; name: string; importance: number } | null,
	asked: null as unknown,
	handler: null as unknown,
	last: null as unknown,
	onResponse: null as ((r: unknown) => void) | null,
	onReceived: null as ((n: unknown) => void) | null,
	scheduled: [] as unknown[],
}));

vi.mock("react-native", () => ({
	Platform: {
		get OS() {
			return phone.os;
		},
	},
}));
vi.mock("expo", () => ({ requireOptionalNativeModule: () => ({}) }));
vi.mock("expo-application", () => ({
	getIosPushNotificationServiceEnvironmentAsync: async () => "development",
}));
vi.mock("expo-notifications", () => ({
	AndroidImportance: { DEFAULT: 5, HIGH: 6 },
	PermissionStatus: { UNDETERMINED: "undetermined" },
	setNotificationChannelAsync: async (
		id: string,
		c: { name: string; importance: number },
	) => {
		phone.calls.push("channel");
		phone.channel = { id, ...c };
		return null;
	},
	getDevicePushTokenAsync: async () => {
		phone.calls.push("token");
		if (phone.token === null) {
			throw new Error(
				"Unable to get Firebase Messaging instance. Did you configure `googleServicesFile` path in app config?",
			);
		}
		return { type: phone.os, data: phone.token };
	},
	getPermissionsAsync: async () => {
		phone.calls.push("permissions");
		return {
			granted: phone.granted,
			canAskAgain: phone.canAskAgain,
			status: phone.status,
		};
	},
	requestPermissionsAsync: async (request: unknown) => {
		phone.calls.push("ask");
		phone.asked = request;
		phone.granted = phone.allows;
		return { granted: phone.granted, canAskAgain: false };
	},
	setNotificationHandler: (h: unknown) => {
		phone.handler = h;
	},
	addNotificationReceivedListener: (on: (n: unknown) => void) => {
		phone.calls.push("listen");
		phone.onReceived = on;
		return { remove: () => {} };
	},
	scheduleNotificationAsync: async (request: unknown) => {
		phone.scheduled.push(request);
		return "id";
	},
	addNotificationResponseReceivedListener: (on: (r: unknown) => void) => {
		phone.onResponse = on;
		return { remove: () => {} };
	},
	getLastNotificationResponseAsync: async () => phone.last,
}));
vi.mock("../api/base", () => ({ apiBase: () => "https://www.percho.co" }));
vi.mock("../updates/restarted", () => ({ restarted: false }));
vi.mock("../supabase", () => ({
	supabase: () => ({
		auth: {
			getSession: async () => ({
				data: {
					session: phone.session ? { access_token: phone.session } : null,
				},
			}),
		},
	}),
}));

const sent: { url: string; init: RequestInit }[] = [];

/** The module afresh: it remembers the token it registered and the tap it opened. */
const load = () => import("./device");

beforeEach(() => {
	vi.resetModules();
	Object.assign(phone, {
		os: "android",
		granted: false,
		canAskAgain: true,
		status: "undetermined",
		allows: true,
		token: "fid-0123456789:APA91b-token",
		session: "session-jwt",
		calls: [],
		channel: null,
		asked: null,
		handler: null,
		last: null,
		onResponse: null,
		onReceived: null,
		scheduled: [],
	});
	sent.length = 0;
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url: string, init: RequestInit) => {
			sent.push({ url, init });
			return new Response(JSON.stringify({ ok: true }), { status: 200 });
		}),
	);
});

describe("an Android phone", () => {
	it("makes its channel, then asks, then registers its FCM token as production", async () => {
		const { askForPush } = await load();
		await askForPush();

		expect(phone.channel).toEqual({
			id: "default",
			name: "Messages and new homes",
			importance: 6,
		});
		// The channel before the token, both before the question.
		expect(phone.calls.slice(0, 4)).toEqual([
			"channel",
			"token",
			"permissions",
			"ask",
		]);
		expect(sent).toHaveLength(1);
		expect(sent[0]?.url).toBe("https://www.percho.co/api/mobile/push-device");
		expect(sent[0]?.init.method).toBe("POST");
		expect(sent[0]?.init.headers).toEqual({
			Authorization: "Bearer session-jwt",
			"Content-Type": "application/json",
		});
		expect(JSON.parse(String(sent[0]?.init.body))).toEqual({
			token: "fid-0123456789:APA91b-token",
			environment: "production",
			platform: "android",
		});
	});

	it("registers nothing when the person says no", async () => {
		phone.allows = false;
		const { askForPush } = await load();
		await askForPush();
		expect(phone.calls).toContain("ask");
		expect(sent).toHaveLength(0);
	});

	it("does not ask again after a no that Android will not ask past", async () => {
		phone.canAskAgain = false;
		const { askForPush, canAskForPush } = await load();
		await askForPush();
		expect(await canAskForPush()).toBe(false);
		expect(phone.calls).not.toContain("ask");
		expect(sent).toHaveLength(0);
	});

	it("is asked by a message opened only when it never was", async () => {
		const { askForPushOnce } = await load();
		await askForPushOnce();
		expect(phone.calls).toContain("ask");
		expect(sent).toHaveLength(1);

		// Said no once: Android would still put the question again.
		Object.assign(phone, { granted: false, status: "denied", calls: [] });
		await askForPushOnce();
		expect(phone.calls).not.toContain("ask");
	});

	it("registers at start without a question when notifications are allowed", async () => {
		phone.granted = true;
		const { registerPushIfAllowed } = await load();
		await registerPushIfAllowed();
		expect(phone.calls).not.toContain("ask");
		expect(phone.channel?.id).toBe("default");
		expect(JSON.parse(String(sent[0]?.init.body))).toMatchObject({
			platform: "android",
			environment: "production",
		});
	});

	it("leaves the question alone at start", async () => {
		const { registerPushIfAllowed, canAskForPush } = await load();
		await registerPushIfAllowed();
		expect(phone.calls).not.toContain("ask");
		expect(sent).toHaveLength(0);
		expect(await canAskForPush()).toBe(true);
	});

	it("registers nothing signed out", async () => {
		phone.granted = true;
		phone.session = null;
		const { registerPushIfAllowed } = await load();
		await registerPushIfAllowed();
		expect(sent).toHaveLength(0);
	});

	it("forgets its token on sign-out", async () => {
		phone.granted = true;
		const { registerPushIfAllowed, forgetPushDevice } = await load();
		await registerPushIfAllowed();
		await forgetPushDevice();
		expect(sent[1]?.init.method).toBe("DELETE");
		expect(JSON.parse(String(sent[1]?.init.body))).toEqual({
			token: "fid-0123456789:APA91b-token",
		});
	});

	it("opens the screen of a tapped push, the one that started the app included", async () => {
		// Started by a tap on a notification the app drew from the server's
		// data: the path beside what the notification was drawn from.
		phone.last = {
			notification: {
				request: {
					identifier: "0:1766500000000000%7031b2e6f9fd7ecd",
					content: {
						data: {
							title: "1 new home for you",
							message: "White Columns $649K.",
							channelId: "default",
							path: "/picks/k7pq2mzx9a",
						},
					},
				},
			},
		};
		const { routeNotifications } = await load();
		const go = vi.fn();
		await routeNotifications(go);
		expect(go).toHaveBeenCalledTimes(1);
		expect(go).toHaveBeenCalledWith({
			pathname: "/picks/[code]",
			params: { code: "k7pq2mzx9a" },
		});

		// Then one that came with the app open.
		const id = "0b6f3c1e-8d2a-4f7b-9c3e-1a2b3c4d5e6f";
		const tap = {
			notification: {
				request: {
					identifier: "0:1766500000000001%7031b2e6f9fd7ecd",
					content: { data: { path: `/messages/${id}` } },
				},
			},
		};
		phone.onResponse?.(tap);
		// Handed over twice, opened once.
		phone.onResponse?.(tap);
		expect(go).toHaveBeenCalledTimes(2);
		expect(go).toHaveBeenLastCalledWith({
			pathname: "/messages/[id]",
			params: { id },
		});
		// Routing a tap reads no token: it works on any build.
		expect(phone.calls).not.toContain("token");
	});

	it("shows a push that comes with the app open as a banner, with its sound", async () => {
		const { routeNotifications } = await load();
		await routeNotifications(vi.fn());
		const handler = phone.handler as {
			handleNotification: () => Promise<unknown>;
		};
		// Without the sound Android shows no banner at all.
		expect(await handler.handleNotification()).toEqual({
			shouldShowBanner: true,
			shouldShowList: true,
			shouldPlaySound: true,
			shouldSetBadge: false,
		});
	});
});

describe("an Android phone with the app open", () => {
	it("shows the server's push itself, once, and nothing else", async () => {
		const { routeNotifications } = await load();
		await routeNotifications(vi.fn());
		const id = "0b6f3c1e-8d2a-4f7b-9c3e-1a2b3c4d5e6f";
		phone.onReceived?.({
			request: {
				identifier: "0:1766500000000002%7031b2e6f9fd7ecd",
				trigger: { type: "push" },
				content: {
					data: {
						title: "Alex Morgan",
						message: "Are you free on Saturday?",
						channelId: "default",
						path: `/messages/${id}`,
					},
				},
			},
		});
		expect(phone.scheduled).toEqual([
			{
				identifier: "0:1766500000000002%7031b2e6f9fd7ecd",
				content: {
					title: "Alex Morgan",
					body: "Are you free on Saturday?",
					data: { path: `/messages/${id}` },
				},
				trigger: { channelId: "default" },
			},
		]);
		// The notice comes back through the same listener, and is left alone.
		phone.onReceived?.({
			request: {
				identifier: "0:1766500000000002%7031b2e6f9fd7ecd",
				trigger: { channelId: "default" },
				content: { data: { path: `/messages/${id}` } },
			},
		});
		expect(phone.scheduled).toHaveLength(1);
	});
});

describe("an Android build made without Firebase", () => {
	beforeEach(() => {
		phone.token = null;
	});

	it("never asks and never registers, and says nothing", async () => {
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		const { askForPush, canAskForPush, registerPushIfAllowed } = await load();

		await expect(askForPush()).resolves.toBeUndefined();
		await expect(canAskForPush()).resolves.toBe(false);
		phone.granted = true;
		await expect(registerPushIfAllowed()).resolves.toBeUndefined();

		expect(phone.calls).not.toContain("ask");
		expect(phone.calls).not.toContain("permissions");
		expect(sent).toHaveLength(0);
		expect(error).not.toHaveBeenCalled();
		expect(warn).not.toHaveBeenCalled();
		vi.restoreAllMocks();
	});

	it("still has nothing to forget on sign-out", async () => {
		const { askForPush, forgetPushDevice } = await load();
		await askForPush();
		await forgetPushDevice();
		expect(sent).toHaveLength(0);
	});
});

describe("an iPhone", () => {
	beforeEach(() => {
		phone.os = "ios";
		phone.token = "ab".repeat(32);
	});

	it("asks and registers as it did: no channel, its APNs host, the same body", async () => {
		const { askForPush } = await load();
		await askForPush();

		expect(phone.calls).toEqual(["permissions", "ask", "token"]);
		expect(phone.channel).toBeNull();
		expect(phone.asked).toEqual({
			ios: { allowAlert: true, allowSound: true, allowBadge: false },
		});
		expect(sent).toHaveLength(1);
		// To the byte, key order included: what builds already out send.
		expect(sent[0]?.init.body).toBe(
			`{"token":"${"ab".repeat(32)}","environment":"sandbox","platform":"ios"}`,
		);
	});

	it("can still be asked before an answer, and registers at start once allowed", async () => {
		const { canAskForPush, registerPushIfAllowed } = await load();
		expect(await canAskForPush()).toBe(true);
		await registerPushIfAllowed();
		expect(sent).toHaveLength(0);
		phone.granted = true;
		await registerPushIfAllowed();
		expect(sent).toHaveLength(1);
		expect(phone.calls).not.toContain("channel");
	});

	it("shows a push that comes with the app open as a banner, quietly, as it did", async () => {
		const { routeNotifications } = await load();
		await routeNotifications(vi.fn());
		// iOS shows its own pushes: the app listens for none to show.
		expect(phone.calls).not.toContain("listen");
		expect(phone.onReceived).toBeNull();
		const handler = phone.handler as {
			handleNotification: () => Promise<unknown>;
		};
		expect(await handler.handleNotification()).toEqual({
			shouldShowBanner: true,
			shouldShowList: true,
			shouldPlaySound: false,
			shouldSetBadge: false,
		});
	});
});

describe("anything that is not a phone", () => {
	it("does nothing", async () => {
		phone.os = "web";
		const { askForPush, canAskForPush, registerPushIfAllowed } = await load();
		await askForPush();
		await registerPushIfAllowed();
		expect(await canAskForPush()).toBe(false);
		expect(phone.calls).toEqual([]);
		expect(sent).toHaveLength(0);
	});
});
