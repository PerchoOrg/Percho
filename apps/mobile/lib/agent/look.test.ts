import { beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.hoisted(() => vi.fn());
vi.mock("expo-router", () => ({ router: { push } }));
vi.mock("react-native", () => ({ Keyboard: { dismiss: vi.fn() } }));

import { choiceFor, lookAtHome, lookAtPlace } from "./look";

const toggle = () => {};

beforeEach(() => push.mockClear());

describe("a page opened from where an agent chooses", () => {
	it("is a home's own page, and is told what its button does", () => {
		lookAtHome("h1", { on: false, toggle });
		expect(push).toHaveBeenCalledWith({
			pathname: "/listing/[id]",
			params: { id: "h1", pick: "h1" },
		});
		expect(choiceFor("h1")).toEqual({
			what: "home",
			id: "h1",
			on: false,
			toggle,
		});
	});

	it("is the Explore page of a community or a city, never its card", () => {
		lookAtPlace(
			{ id: "c1", slug: "windward", kind: "community" },
			{ on: true, toggle },
		);
		expect(push).toHaveBeenLastCalledWith({
			pathname: "/community/[slug]",
			params: { slug: "windward", pick: "c1" },
		});
		lookAtPlace(
			{ id: "city:suwanee-ga", slug: "suwanee-ga", kind: "city" },
			{ on: false, full: 5, toggle },
		);
		expect(push).toHaveBeenLastCalledWith({
			pathname: "/city/[slug]",
			params: { slug: "suwanee-ga", pick: "city:suwanee-ga" },
		});
		expect(choiceFor("city:suwanee-ga")?.what).toBe("city");
	});

	it("has no button when it was opened any other way", () => {
		lookAtHome("h1", { on: false, toggle });
		expect(choiceFor(undefined)).toBeNull();
		expect(choiceFor("h2")).toBeNull();
	});
});
