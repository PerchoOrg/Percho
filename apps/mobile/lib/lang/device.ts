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
 * Android has no such store (`Settings` answers nothing there). Its language
 * is read off React Native's own `I18nManager`, at once as well; the one
 * chosen is kept in AsyncStorage and comes a moment later (phase1607 — until
 * then an Android phone was always in English and forgot a choice).
 *
 * Imported by the root layout for its effect.
 */
import { isLang, langOf } from "@percho/shared/lang";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { I18nManager, Platform, Settings } from "react-native";
import { useLangStore } from "../../state/lang";
import { dropKeptLanguages } from "./served";

const KEY = "percho.lang";

const ios = Platform.OS === "ios";
const tags: unknown = ios
	? Settings.get("AppleLanguages")
	: [I18nManager.getConstants().localeIdentifier];
const phone = langOf(
	Array.isArray(tags)
		? tags.filter((t): t is string => typeof t === "string")
		: [],
);
const kept: unknown = ios ? Settings.get(KEY) : null;
const chosen = isLang(kept) ? kept : null;
const lang = chosen ?? phone;

useLangStore.setState({ chosen, lang });
dropKeptLanguages();

useLangStore.subscribe((s, prev) => {
	if (s.chosen === prev.chosen) return;
	if (ios) Settings.set({ [KEY]: s.chosen ?? "" });
	else void AsyncStorage.setItem(KEY, s.chosen ?? "");
});

if (!ios)
	void AsyncStorage.getItem(KEY).then((said) => {
		// Not over a choice made while it was being read.
		if (isLang(said) && useLangStore.getState().chosen === null)
			useLangStore.getState().choose(said);
	});
