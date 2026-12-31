import { afterEach, describe, expect, it, vi } from "vitest";

/** What the phone keeps between two openings. */
const disk = new Map<string, string>();

/** Opens the app on a phone: what `react-native` answers, then `device.ts`. */
async function openOn(
	os: "ios" | "android",
	phone: { languages?: string[]; locale?: string; kept?: string },
) {
	const kept: Record<string, unknown> = {
		AppleLanguages: phone.languages,
		"percho.lang": phone.kept,
	};
	vi.resetModules();
	vi.doMock("react-native", () => ({
		Platform: { OS: os },
		// Off iOS it answers nothing and keeps nothing, as React Native's does.
		Settings:
			os === "ios"
				? {
						get: (key: string) => kept[key],
						set: (more: object) => Object.assign(kept, more),
					}
				: { get: () => null, set: () => {} },
		I18nManager: { getConstants: () => ({ localeIdentifier: phone.locale }) },
	}));
	vi.doMock("@react-native-async-storage/async-storage", () => ({
		default: {
			getItem: async (key: string) => disk.get(key) ?? null,
			setItem: async (key: string, value: string) => {
				disk.set(key, value);
			},
			multiRemove: async (keys: string[]) => {
				for (const key of keys) disk.delete(key);
			},
		},
	}));
	await import("./device");
	const { useLangStore } = await import("../../state/lang");
	return { store: useLangStore, atOnce: useLangStore.getState().lang };
}
const settle = () => new Promise((done) => setTimeout(done, 0));

describe("the language the app opens in", () => {
	afterEach(() => {
		vi.doUnmock("react-native");
		vi.doUnmock("@react-native-async-storage/async-storage");
		disk.clear();
	});

	it("is an iPhone's own, the first of its list the app has", async () => {
		expect((await openOn("ios", { languages: ["zh-Hans-US"] })).atOnce).toBe(
			"zh",
		);
		expect(
			(await openOn("ios", { languages: ["fr-FR", "ko-KR", "en-US"] })).atOnce,
		).toBe("ko");
		expect((await openOn("ios", { languages: ["fr-FR"] })).atOnce).toBe("en");
	});

	it("is the one chosen on an iPhone, over its own", async () => {
		const { atOnce } = await openOn("ios", {
			languages: ["zh-Hans-US"],
			kept: "en",
		});
		expect(atOnce).toBe("en");
	});

	it("is an Android phone's own", async () => {
		for (const [locale, lang] of [
			["zh_CN_#Hans", "zh"],
			["es_US", "es"],
			["vi_VN", "vi"],
			["fr_FR", "en"],
		] as const)
			expect((await openOn("android", { locale })).atOnce).toBe(lang);
	});

	it("is remembered on Android once chosen", async () => {
		const first = await openOn("android", { locale: "zh_CN_#Hans" });
		first.store.getState().choose("en");
		await settle();
		const again = await openOn("android", { locale: "zh_CN_#Hans" });
		await settle();
		expect(again.store.getState()).toMatchObject({ chosen: "en", lang: "en" });
	});
});
