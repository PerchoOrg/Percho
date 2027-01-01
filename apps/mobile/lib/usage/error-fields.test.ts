import { describe, expect, it } from "vitest";
import { errorFields } from "./error-fields";

describe("errorFields", () => {
	it("keeps what an error says, cut short, with no email in it", () => {
		const e = new TypeError(`no name for ann@example.com ${"x".repeat(500)}`);
		const f = errorFields(e);
		expect(f.name).toBe("TypeError");
		expect(f.message.startsWith("no name for <email> xxx")).toBe(true);
		expect(f.message).toHaveLength(300);
		expect(f.stack).not.toContain("ann@example.com");
		expect(f.stack?.length ?? 0).toBeLessThanOrEqual(1500);
	});

	it("names a frame's file without its folders", () => {
		const e = new Error("no price");
		e.stack =
			"Error: no price\n    at P (/var/containers/Bundle/Application/4C2A/Percho.app/main.jsbundle:12:3456)";
		expect(errorFields(e).stack).toBe(
			"Error: no price\n    at P (main.jsbundle:12:3456)",
		);
	});

	it("takes what is thrown that is no error", () => {
		expect(errorFields("offline")).toEqual({
			name: "string",
			message: "offline",
			stack: null,
		});
		expect(errorFields(undefined).message).toBe("undefined");
	});
});
