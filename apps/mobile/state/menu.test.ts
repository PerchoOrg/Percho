import { describe, expect, it } from "vitest";
import { useMenu } from "./menu";

describe("the Android menu", () => {
	it("holds its lines while open and none once closed", () => {
		const go = () => {};
		useMenu
			.getState()
			.open([{ label: "Report", go, destructive: true }], "取消");
		expect(useMenu.getState().lines).toEqual([
			{ label: "Report", go, destructive: true },
		]);
		expect(useMenu.getState().cancel).toBe("取消");
		useMenu.getState().close();
		expect(useMenu.getState().lines).toBeNull();
	});
});
