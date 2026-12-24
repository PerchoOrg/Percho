#!/usr/bin/env node
/**
 * Put the Android settings into `apps/mobile/app.json`, in place (phase1232).
 *
 * They are kept in `apps/mobile/app.android.json` because an `android` block
 * in `app.json` changes the iOS fingerprint too, and main's OTAs would no
 * longer reach the iOS builds already out. Whatever needs the block — a build,
 * an Android OTA, the Android fingerprint — calls this first and puts
 * `app.json` back afterwards (`build-android-local.sh`, `ota-android.sh`).
 *
 * The Google Maps key is not in the repo: `~/.config/percho/android-maps-key`.
 * `google-services.json` (Firebase project `percho-28de4`, for push) is not in
 * the repo either: the caller copies `~/.config/percho/google-services.json`
 * beside `app.json` for the call. Without it the build has no push and nothing
 * else changes.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const mobile = join(dirname(fileURLToPath(import.meta.url)), "../../apps/mobile");
const app = JSON.parse(readFileSync(join(mobile, "app.json"), "utf8"));
const android = JSON.parse(readFileSync(join(mobile, "app.android.json"), "utf8"));
const apiKey = readFileSync(
	process.env.MAPS_KEY_FILE ?? join(homedir(), ".config/percho/android-maps-key"),
	"utf8",
).trim();

app.expo.android = {
	...android,
	config: { googleMaps: { apiKey } },
	...(existsSync(join(mobile, "google-services.json"))
		? { googleServicesFile: "./google-services.json" }
		: {}),
};
writeFileSync(join(mobile, "app.json"), `${JSON.stringify(app, null, 2)}\n`);
