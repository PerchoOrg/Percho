import AsyncStorage from "@react-native-async-storage/async-storage";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useLangStore } from "../../state/lang";
import { useTranslatedFilms } from "./films";
import { loadServed } from "./served";

const UID = "a976813a113f0233156c57d503fbfe25";
const body = {
	words: { "City incorporation": "建市" },
	films: { [UID]: [[0, 0.1, "穿过石门和花坛"]] },
};
const answer = (b: unknown) =>
	vi.fn(async () => new Response(JSON.stringify(b)));

describe("what the server adds for a language", () => {
	beforeEach(async () => {
		await AsyncStorage.removeItem("percho-v3:lang:zh:v1");
		useLangStore.setState({
			phone: "zh",
			chosen: null,
			lang: "zh",
			served: null,
		});
		useTranslatedFilms.setState({ films: {} });
	});
	afterEach(() => {
		vi.unstubAllGlobals();
		useLangStore.setState({
			phone: "en",
			chosen: null,
			lang: "en",
			served: null,
		});
	});

	it("is asked for, used and kept", async () => {
		vi.stubGlobal("fetch", answer(body));
		await loadServed("zh");
		expect(useLangStore.getState().served).toEqual(body.words);
		expect(useTranslatedFilms.getState().films[UID]?.[0]?.text).toBe(
			"穿过石门和花坛",
		);
		// The next launch has it with no network.
		useLangStore.setState({ served: null });
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => {
				throw new Error("offline");
			}),
		);
		await loadServed("zh");
		expect(useLangStore.getState().served).toEqual(body.words);
	});

	it("is not asked for in English", async () => {
		const fetched = answer(body);
		vi.stubGlobal("fetch", fetched);
		await loadServed("en");
		expect(fetched).not.toHaveBeenCalled();
	});

	it("is dropped when the buyer has changed the language meanwhile", async () => {
		vi.stubGlobal("fetch", answer(body));
		const loading = loadServed("zh");
		useLangStore.getState().choose("ko");
		await loading;
		expect(useLangStore.getState().lang).toBe("ko");
		expect(useLangStore.getState().served).toBeNull();
		expect(useTranslatedFilms.getState().films).toEqual({});
	});
});

describe("choosing a language", () => {
	it("wins over the phone's, and null follows the phone again", () => {
		useLangStore.setState({ phone: "zh", chosen: null, lang: "zh" });
		useLangStore.getState().choose("en");
		expect(useLangStore.getState().lang).toBe("en");
		useLangStore.getState().choose(null);
		expect(useLangStore.getState().lang).toBe("zh");
		useLangStore.setState({ phone: "en", chosen: null, lang: "en" });
	});
});
