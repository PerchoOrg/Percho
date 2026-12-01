import { describe, expect, it, vi } from "vitest";

vi.mock("@react-native-async-storage/async-storage", () => ({ default: {} }));

import { shouldAskRole } from "./role-ask";

const base = {
	userId: "u1",
	agentFor: "u1",
	agentKnown: true,
	isAgent: false,
	answered: [] as string[],
	pathname: "/feed",
};

describe("shouldAskRole", () => {
	it("asks a signed-in account with no agent card that has not answered", () => {
		expect(shouldAskRole(base)).toBe(true);
	});
	it("does not ask a signed-out phone", () => {
		expect(shouldAskRole({ ...base, userId: null })).toBe(false);
	});
	it("does not ask an agent", () => {
		expect(shouldAskRole({ ...base, isAgent: true })).toBe(false);
	});
	it("waits for the server's answer about this account", () => {
		expect(shouldAskRole({ ...base, agentKnown: false })).toBe(false);
		expect(shouldAskRole({ ...base, agentFor: "someone-else" })).toBe(false);
	});
	it("waits until the phone's list of answers is read", () => {
		expect(shouldAskRole({ ...base, answered: null })).toBe(false);
	});
	it("asks once per account", () => {
		expect(shouldAskRole({ ...base, answered: ["u1"] })).toBe(false);
		expect(shouldAskRole({ ...base, answered: ["u2"] })).toBe(true);
	});
	it("never lands on sign-in, the question itself or an agent screen", () => {
		for (const pathname of [
			"/auth",
			"/set-password",
			"/welcome",
			"/agent/join",
			"/agent/new",
		]) {
			expect(shouldAskRole({ ...base, pathname })).toBe(false);
		}
		expect(shouldAskRole({ ...base, pathname: "/agents-list" })).toBe(true);
	});
});
