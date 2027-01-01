import { beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({
	canDismiss: vi.fn(() => true),
	dismissAll: vi.fn(),
	navigate: vi.fn(),
	push: vi.fn(),
}));
const updatePick = vi.hoisted(() => vi.fn(async () => ({ ok: true })));
const askForPush = vi.hoisted(() => vi.fn());
vi.mock("expo-router", () => ({ router }));
vi.mock("../push/device", () => ({ askForPush }));
vi.mock("./api", () => ({ updatePick }));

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

	it("takes several sent at once, and ends on who picked what", () => {
		usePicksDraft
			.getState()
			.patch("u1", { lists: { "": "link", Emily: "e", Daniel: "d" } });
		expect(sentTo("u1", "Emily", "Daniel")).toBe(true);
		expect(updatePick).toHaveBeenCalledWith("link", { shared: true });
		expect(router.push).toHaveBeenCalledWith({
			pathname: "/agent/picks/[id]",
			params: { id: "link" },
		});
	});

	it("ends once a link for anyone is out", () => {
		usePicksDraft
			.getState()
			.reset("u1", { anyone: true, lists: { "": "link" } });
		expect(sentTo("u1", "")).toBe(true);
		expect(router.push).toHaveBeenCalledOnce();
	});

	it("does not ask for notices when the agent turned new homes off", () => {
		usePicksDraft.getState().patch("u1", { watchNew: false });
		sentTo("u1", "Emily");
		sentTo("u1", "Daniel");
		expect(askForPush).not.toHaveBeenCalled();
	});
});
