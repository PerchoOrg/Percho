import { describe, expect, it } from "vitest";
import { payment } from "../community/payment";
import { payLanes } from "./pay";

const place = (priceUsd: number, hoaMonthlyUsd = 0) => ({
	priceUsd,
	taxRate: 0.01,
	hoaMonthlyUsd,
});
const buyer = { downPct: 20, ratePct: 6.5 };

describe("payLanes", () => {
	it("is the sum the place's own page prints, and what is put down", () => {
		const { lanes } = payLanes([place(500_000, 100)], buyer);
		expect(lanes[0]).toEqual({
			...payment({ ...place(500_000, 100), ...buyer }),
			downUsd: 100_000,
		});
	});

	it("marks the lowest month only when it is a hundred dollars clear", () => {
		expect(payLanes([place(900_000), place(500_000)], buyer).best).toBe(1);
		expect(payLanes([place(500_000), place(505_000)], buyer).best).toBeNull();
	});

	it("leaves a lane empty where the place has no price", () => {
		expect(payLanes([undefined, place(500_000)], buyer).lanes[0]).toBeNull();
	});
});
