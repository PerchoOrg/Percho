import { describe, expect, it } from "vitest";
import { accountRows } from "./account-rows";

describe("accountRows", () => {
	it("an agent: Personal Voice, then the two", () => {
		expect(accountRows({ agent: true, hasEmail: true })).toEqual([
			"voice",
			"password",
			"delete",
		]);
	});

	it("an account that is not an agent: the way to become one, then the two", () => {
		expect(accountRows({ agent: false, hasEmail: true })).toEqual([
			"claim",
			"password",
			"delete",
		]);
	});

	it("offers neither while it is not known whether the account is an agent", () => {
		expect(accountRows({ agent: null, hasEmail: true })).toEqual([
			"password",
			"delete",
		]);
	});

	it("an account with no address has no password to change", () => {
		expect(accountRows({ agent: false, hasEmail: false })).toEqual([
			"claim",
			"delete",
		]);
	});

	it("keeps Change password and Delete account last and together, whoever it is", () => {
		for (const agent of [true, false, null]) {
			const rows = accountRows({ agent, hasEmail: true });
			expect(rows.slice(-2)).toEqual(["password", "delete"]);
		}
	});
});
