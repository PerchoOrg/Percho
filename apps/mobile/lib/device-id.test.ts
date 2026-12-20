import { beforeEach, describe, expect, it, vi } from "vitest";

const keychain = new Map<string, string>();
let broken = false;

vi.mock("expo-secure-store", () => ({
	AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 0,
	getItemAsync: async (key: string) => {
		if (broken) throw new Error("keychain locked");
		return keychain.get(key) ?? null;
	},
	setItemAsync: async (key: string, value: string) => {
		keychain.set(key, value);
	},
}));

let install = "install-1";
vi.mock("./install-id", () => ({ installId: async () => install }));

// A fresh module each time: the id is cached for the life of the app.
const load = async () => {
	vi.resetModules();
	return (await import("./device-id")).deviceId;
};

describe("deviceId", () => {
	beforeEach(() => {
		keychain.clear();
		broken = false;
		install = "install-1";
	});

	it("takes the install's own id the first time, so a counted phone keeps its history", async () => {
		expect(await (await load())()).toBe("install-1");
	});

	it("is the same phone after a reinstall mints a new install id", async () => {
		await (await load())();
		install = "install-2";
		expect(await (await load())()).toBe("install-1");
	});

	it("gives nothing when the keychain cannot be read — the server counts the install", async () => {
		broken = true;
		expect(await (await load())()).toBeNull();
	});
});
