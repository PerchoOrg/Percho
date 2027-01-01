import { describe, expect, it } from "vitest";
import { setMuted } from "./mute";

/** A player that counts the writes of `muted`. */
function player(muted: boolean) {
	let value = muted;
	const p = {
		writes: 0,
		get muted() {
			return value;
		},
		set muted(next: boolean) {
			value = next;
			p.writes += 1;
		},
	};
	return p;
}

describe("a player's muted is written only when it differs", () => {
	it("does not write the value the player already has", () => {
		const p = player(false);
		setMuted(p, false);
		setMuted(p, false);
		expect(p.writes).toBe(0);
	});

	it("writes a change once", () => {
		const p = player(false);
		setMuted(p, true);
		setMuted(p, true);
		expect(p.muted).toBe(true);
		expect(p.writes).toBe(1);
	});
});
