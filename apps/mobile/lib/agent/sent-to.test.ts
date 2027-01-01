import { beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({
	canDismiss: vi.fn(() => true),
	dismissAll: vi.fn(),
	navigate: vi.fn(),
	push: vi.fn(),
}));
const updatePick = vi.hoisted(() => vi.fn(async () => ({ ok: true })));
const loadPicks = vi.hoisted(() => vi.fn());
const askForPush = vi.hoisted(() => vi.fn());
vi.mock("expo-router", () => ({ router }));
vi.mock("../push/device", () => ({ askForPush }));
vi.mock("./api", () => ({ updatePick }));
vi.mock("../../state/agent", () => ({
	useAgentStore: { getState: () => ({ loadPicks }) },
}));

import { usePicksDraft } from "../../state/picks-draft";
import { sentTo } from "./sent-to";

const sent = () => usePicksDraft.getState().draft.sent;

describe("sentTo", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		usePicksDraft.getState().reset("u1", { clients: ["Emily", "Daniel"] });
	});

	it("keeps the flow open while a client is left", async () => {
		expect(await sentTo("u1", "Emily")).toBe(false);
		expect(sent()).toEqual(["Emily"]);
		expect(router.navigate).not.toHaveBeenCalled();
	});

	it("counts a client sent to twice once", async () => {
		await sentTo("u1", "Emily");
		expect(await sentTo("u1", "Emily")).toBe(false);
		expect(sent()).toEqual(["Emily"]);
	});

	it("ends the flow after the last: the draft cleared, the Agent tab shown", async () => {
		await sentTo("u1", "Emily");
		expect(await sentTo("u1", "Daniel")).toBe(true);
		expect(usePicksDraft.getState().draft.clients).toEqual([]);
		expect(router.dismissAll).toHaveBeenCalledOnce();
		expect(router.navigate).toHaveBeenCalledWith("/(tabs)/agent");
		expect(askForPush).toHaveBeenCalledOnce();
	});

	it("takes several sent at once, and ends on who picked what", async () => {
		usePicksDraft
			.getState()
			.patch("u1", { lists: { "": "link", Emily: "e", Daniel: "d" } });
		expect(await sentTo("u1", "Emily", "Daniel")).toBe(true);
		expect(updatePick).toHaveBeenCalledWith("link", { shared: true });
		expect(router.push).toHaveBeenCalledWith({
			pathname: "/agent/picks/[id]",
			params: { id: "link" },
		});
	});

	it("says the link is out before the page that reads it opens", async () => {
		usePicksDraft
			.getState()
			.patch("u1", { lists: { "": "link", Emily: "e", Daniel: "d" } });
		let said = () => {};
		updatePick.mockReturnValueOnce(
			new Promise((resolve) => {
				said = () => resolve({ ok: true });
			}),
		);
		const sending = sentTo("u1", "Emily", "Daniel");
		await Promise.resolve();
		expect(router.push).not.toHaveBeenCalled();
		said();
		await sending;
		expect(router.push).toHaveBeenCalledOnce();
		expect(loadPicks).toHaveBeenCalledOnce();
	});

	it("does not say it twice of a link that was shared itself", async () => {
		usePicksDraft
			.getState()
			.patch("u1", { lists: { "": "link", Emily: "e", Daniel: "d" } });
		expect(await sentTo("u1", "", "Emily", "Daniel")).toBe(true);
		expect(updatePick).not.toHaveBeenCalled();
		expect(router.push).toHaveBeenCalledOnce();
	});

	it("ends once a link for anyone is out", async () => {
		usePicksDraft
			.getState()
			.reset("u1", { anyone: true, lists: { "": "link" } });
		expect(await sentTo("u1", "")).toBe(true);
		expect(router.push).toHaveBeenCalledOnce();
	});

	it("does not ask for notices when the agent turned new homes off", async () => {
		usePicksDraft.getState().patch("u1", { watchNew: false });
		await sentTo("u1", "Emily");
		await sentTo("u1", "Daniel");
		expect(askForPush).not.toHaveBeenCalled();
	});
});
