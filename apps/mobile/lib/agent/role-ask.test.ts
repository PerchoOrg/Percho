import { describe, expect, it, vi } from "vitest";

vi.mock("@react-native-async-storage/async-storage", () => ({ default: {} }));

import { type RoleState, isRoleBusy, roleRoute } from "./role-ask";

const out: RoleState = {
	stage: "none",
	userId: null,
	agentFor: null,
	agentKnown: false,
	isAgent: false,
};
const signedIn: RoleState = {
	...out,
	userId: "u1",
	agentFor: "u1",
	agentKnown: true,
};

describe("roleRoute", () => {
	it("waits until the phone's answer is read", () => {
		expect(roleRoute({ ...out, stage: null })).toBe(null);
	});
	it("asks a phone that said nothing for nothing: it opens on the feed", () => {
		expect(roleRoute(out)).toBe(null);
		expect(roleRoute(signedIn)).toBe(null);
		expect(roleRoute({ ...signedIn, agentKnown: false })).toBe(null);
	});
	it("finishes an agent's account that signs in on a phone that said nothing", () => {
		expect(roleRoute({ ...signedIn, isAgent: true })).toBe("done");
		expect(roleRoute({ ...signedIn, isAgent: true, agentFor: "u2" })).toBe(
			null,
		);
	});
	it("sends an agent to sign up, then to the card, until the card exists", () => {
		expect(roleRoute({ ...out, stage: "agent" })).toBe("/auth?role=agent");
		expect(roleRoute({ ...signedIn, stage: "agent", agentKnown: false })).toBe(
			null,
		);
		expect(roleRoute({ ...signedIn, stage: "agent" })).toBe(
			"/agent/join?first=1",
		);
		expect(roleRoute({ ...signedIn, stage: "agent", isAgent: true })).toBe(
			"done",
		);
	});
	it("owes a buyer no sign-up: a phone left on that step is done, signed in or not", () => {
		expect(roleRoute({ ...out, stage: "buyer" })).toBe("done");
		expect(roleRoute({ ...signedIn, stage: "buyer" })).toBe("done");
		expect(roleRoute({ ...signedIn, stage: "buyer", agentKnown: false })).toBe(
			"done",
		);
	});
	it("asks nothing more of a finished phone", () => {
		expect(roleRoute({ ...out, stage: "done" })).toBe(null);
		expect(roleRoute({ ...signedIn, stage: "done" })).toBe(null);
	});
});

describe("isRoleBusy", () => {
	it("never lands on sign-in or an agent screen", () => {
		for (const p of ["/auth", "/set-password", "/agent/join", "/agent/new"]) {
			expect(isRoleBusy(p)).toBe(true);
		}
		expect(isRoleBusy("/agents-list")).toBe(false);
		expect(isRoleBusy("/feed")).toBe(false);
	});
});
