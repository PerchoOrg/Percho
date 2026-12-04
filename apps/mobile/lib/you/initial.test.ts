import { describe, expect, it } from "vitest";
import { accountInitial } from "./initial";

describe("accountInitial", () => {
	it("is the email's first letter, upper case", () => {
		expect(accountInitial("alex@example.com")).toBe("A");
		expect(accountInitial("  bo@x.co")).toBe("B");
	});

	it("is a dot when there is no email", () => {
		expect(accountInitial(null)).toBe("•");
		expect(accountInitial("")).toBe("•");
	});
});
