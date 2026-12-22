import { beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({
	canDismiss: vi.fn(() => true),
	dismissAll: vi.fn(),
	navigate: vi.fn(),
}));
const askForPush = vi.hoisted(() => vi.fn());
vi.mock("expo-router", () => ({ router }));
vi.mock("../push/device", () => ({ askForPush }));

import { usePicksDraft } from "../../state/picks-draft";
import { sentTo } from "./sent-to";

const sent = () => usePicksDraft.getState().draft.sent;

describe("sentTo", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		usePicksDraft.getState().reset("u1", { clients: ["Emily", "Daniel"] });
	});

	it("keeps the flow open while a client is left", () => {
		expect(sentTo("u1", "Emily")).toBe(false);
		expect(sent()).toEqual(["Emily"]);
		expect(router.navigate).not.toHaveBeenCalled();
	});

	it("counts a client sent to twice once", () => {
		sentTo("u1", "Emily");
		expect(sentTo("u1", "Emily")).toBe(false);
		expect(sent()).toEqual(["Emily"]);
	});

	it("ends the flow after the last: the draft cleared, the Agent tab shown", () => {
		sentTo("u1", "Emily");
		expect(sentTo("u1", "Daniel")).toBe(true);
		expect(usePicksDraft.getState().draft.clients).toEqual([]);
		expect(router.dismissAll).toHaveBeenCalledOnce();
		expect(router.navigate).toHaveBeenCalledWith("/(tabs)/agent");
		expect(askForPush).toHaveBeenCalledOnce();
	});

	it("does not ask for notices when the agent turned new homes off", () => {
		usePicksDraft.getState().patch("u1", { watchNew: false });
		sentTo("u1", "Emily");
		sentTo("u1", "Daniel");
		expect(askForPush).not.toHaveBeenCalled();
	});
});
