import { describe, expect, it } from "vitest";
import { nameInitials } from "./initial";

describe("nameInitials", () => {
	it("takes the first letters of the first two words", () => {
		expect(nameInitials("Qiao Xue")).toBe("QX");
		expect(nameInitials("diane e. kelly")).toBe("DE");
	});

	it("is a dot for an empty name", () => {
		expect(nameInitials("")).toBe("•");
	});
});
