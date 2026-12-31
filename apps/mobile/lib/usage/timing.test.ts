import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api/base", () => ({ apiBase: () => "https://www.percho.co" }));
vi.mock("./track", () => ({ trackUsage: vi.fn() }));

import { timedRoute } from "./timing";

const base = "https://www.percho.co";

describe("timedRoute", () => {
	it("files a request under the route the server named", () => {
		expect(
			timedRoute(
				`${base}/api/mobile/community/dove-lake?x=1`,
				base,
				"/api/mobile/community/[id]",
			),
		).toBe("/api/mobile/community/[id]");
	});

	it("drops the query, and ids it can see, when the server named none", () => {
		expect(timedRoute(`${base}/api/mobile/feed?videosOnly=1`, base, null)).toBe(
			"/api/mobile/feed",
		);
		expect(
			timedRoute(
				`${base}/api/mobile/listing/9e177ed8-ff41-4880-a53b-38dd60471c60/similar`,
				base,
				null,
			),
		).toBe("/api/mobile/listing/[id]/similar");
	});

	it("times neither another host nor the usage events themselves", () => {
		expect(
			timedRoute("https://videodelivery.net/x/manifest.m3u8", base, null),
		).toBeNull();
		expect(timedRoute(`${base}/api/mobile/events`, base, null)).toBeNull();
		expect(timedRoute(`${base}/demos/x`, base, null)).toBeNull();
	});
});

describe("markFeedReady", () => {
	const launch = async () => {
		vi.resetModules();
		const { trackUsage } = await import("./track");
		vi.mocked(trackUsage).mockClear();
		return { ...(await import("./timing")), trackUsage };
	};
	let app: Awaited<ReturnType<typeof launch>>;
	beforeEach(async () => {
		app = await launch();
	});

	it("is filed once for a launch that opens on the feed", () => {
		app.noteScreen("/");
		app.noteScreen("/feed");
		app.markFeedReady();
		app.markFeedReady();
		expect(app.trackUsage).toHaveBeenCalledTimes(1);
	});

	it("is not filed when the launch opened elsewhere, however late the feed is seen", () => {
		app.noteScreen("/");
		app.noteScreen("/search");
		app.noteScreen("/feed");
		app.markFeedReady();
		expect(app.trackUsage).not.toHaveBeenCalled();
	});
});
