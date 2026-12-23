/**
 * Asks for an App Store rating with iOS's own star sheet (phase1158), when
 * `rule.ts` says so. The count is kept on the phone and nowhere else.
 *
 * Needs a store build: `expo-store-review` is native, so nothing here reaches
 * a build made before it. TestFlight builds never show the sheet.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as StoreReview from "expo-store-review";
import { NEVER_ASKED, type ReviewAsk, afterFilm } from "./rule";

const KEY = "percho-v3:review-ask:v1";

async function read(): Promise<ReviewAsk> {
	const raw = await AsyncStorage.getItem(KEY);
	if (!raw) return NEVER_ASKED;
	const kept = JSON.parse(raw) as Partial<ReviewAsk>;
	return {
		days: Array.isArray(kept.days) ? kept.days.map(String) : [],
		films: typeof kept.films === "number" ? kept.films : 0,
		askedAt: typeof kept.askedAt === "number" ? kept.askedAt : null,
	};
}

/** One film at a time: two cards leaving together must not both read the old count. */
let last: Promise<void> = Promise.resolve();

/** A film was watched through. Never throws — it is called as a film leaves. */
export function filmWatchedThrough(): void {
	last = last
		.then(async () => {
			const { next, ask } = afterFilm(await read(), Date.now());
			await AsyncStorage.setItem(KEY, JSON.stringify(next));
			if (ask && (await StoreReview.isAvailableAsync())) {
				await StoreReview.requestReview();
			}
		})
		.catch(() => {});
}
