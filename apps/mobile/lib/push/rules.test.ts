import { describe, expect, it } from "vitest";
import { apnsEnvironment, notificationHref } from "./rules";

describe("apnsEnvironment", () => {
	it("is sandbox only for a development-signed build", () => {
		expect(apnsEnvironment("development")).toBe("sandbox");
		expect(apnsEnvironment("production")).toBe("production");
		// TestFlight and the App Store carry no profile.
		expect(apnsEnvironment(null)).toBe("production");
		expect(apnsEnvironment(undefined)).toBe("production");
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
