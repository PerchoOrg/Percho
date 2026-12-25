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
 *
 * Two settings Android needs are options of a PLUGIN, not keys of the
 * `android` block, so they cannot live in `app.android.json`. They are put in
 * here, for the same reason and for as long (`androidPlugins` below).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const mobile = join(dirname(fileURLToPath(import.meta.url)), '../../apps/mobile');
const app = JSON.parse(readFileSync(join(mobile, 'app.json'), 'utf8'));
const android = JSON.parse(readFileSync(join(mobile, 'app.android.json'), 'utf8'));
const apiKey = readFileSync(
  process.env.MAPS_KEY_FILE ?? join(homedir(), '.config/percho/android-maps-key'),
  'utf8',
).trim();

/**
 * A plugin's options for an Android build, laid over what `app.json` gives it.
 *
 *   · expo-notifications — the small icon a notification is drawn with, and
 *     the colour Android tints it. Without one Android takes the launcher
 *     icon and keeps only its alpha: a full square, drawn as a ring. The
 *     plugin writes the pair for both drawers of a notification —
 *     expo-notifications' own and Firebase's — and names the app's channel
 *     (`PUSH_CHANNEL_ID`) as the one Firebase falls back to.
 *   · expo-splash-screen — the native launch screen in the colour of the
 *     launch layer that takes over from it (`colors.bg`, white since
 *     phase492). `app.json` still says the old paper, #F7F5F0, and the
 *     hand-over showed as a jump from cream to white. Android only: the same
 *     change for the iPhone is a change to `app.json`.
 *   · expo-media-library — `ACCESS_MEDIA_LOCATION`. Without it Android 10+
 *     hands over a library photo with where it was taken struck out, and
 *     that place is what names the neighbourhood of a Spotlight
 *     (`lib/agent/device.ts`). The release check's manifest did not have it.
 */
const androidPlugins = {
  'expo-notifications': {
    icon: './assets/notification-icon.png',
    color: '#0E6B57',
    defaultChannel: 'default',
  },
  'expo-splash-screen': { android: { backgroundColor: '#FFFFFF' } },
  'expo-media-library': { isAccessMediaLocationEnabled: true },
};
const seen = new Set();
app.expo.plugins = app.expo.plugins.map((entry) => {
  const [name, options] = Array.isArray(entry) ? entry : [entry, {}];
  const more = androidPlugins[name];
  if (!more) return entry;
  seen.add(name);
  return [name, { ...options, ...more }];
});
for (const name of Object.keys(androidPlugins)) {
  // A plugin renamed or dropped from `app.json` must not lose its Android
  // options without a word.
  if (!seen.has(name)) throw new Error(`android-app-json: no "${name}" plugin in app.json`);
}

app.expo.android = {
  ...android,
  config: { googleMaps: { apiKey } },
  ...(existsSync(join(mobile, 'google-services.json'))
    ? { googleServicesFile: './google-services.json' }
    : {}),
};
writeFileSync(join(mobile, 'app.json'), `${JSON.stringify(app, null, 2)}\n`);
