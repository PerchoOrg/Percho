import { describe, expect, it } from "vitest";
import { accountInitial, nameInitials } from "./initial";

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

describe("nameInitials", () => {
	it("takes the first letters of the first two words", () => {
		expect(nameInitials("Qiao Xue")).toBe("QX");
		expect(nameInitials("diane e. kelly")).toBe("DE");
	});

	it("is a dot for an empty name", () => {
		expect(nameInitials("")).toBe("•");
	});
});
