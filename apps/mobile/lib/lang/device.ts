/**
 * The phone's language, and the one chosen, kept where iOS keeps settings
 * (phase1123).
 *
 * `Settings` is NSUserDefaults, read whole before the first line of the app
 * runs — so the first screen is already in the buyer's language. AsyncStorage,
 * where the app's other choices are, answers a moment later: an English
 * Welcome that turned Chinese. It is also where iOS puts its own list of the
 * person's languages (`AppleLanguages`), so nothing native is added.
 *
 * Imported by the root layout for its effect.
 */
import { isLang, langOf } from "@percho/shared/lang";
import { Settings } from "react-native";
import { useLangStore } from "../../state/lang";
import { loadServed } from "./served";

const KEY = "percho.lang";

const tags: unknown = Settings.get("AppleLanguages");
const phone = langOf(
	Array.isArray(tags)
		? tags.filter((t): t is string => typeof t === "string")
		: [],
);
const kept: unknown = Settings.get(KEY);
const chosen = isLang(kept) ? kept : null;
const lang = chosen ?? phone;

useLangStore.setState({ phone, chosen, lang });
void loadServed(lang);

useLangStore.subscribe((s, prev) => {
	if (s.chosen !== prev.chosen) Settings.set({ [KEY]: s.chosen ?? "" });
	if (s.lang !== prev.lang) void loadServed(s.lang);
});
