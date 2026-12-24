# Android release

How the Android app is built, signed, linked and put into Google Play. The iOS
side is `docs/ios-release.md`; what the two share is said there once and not
repeated here.

State on 2026-12-24: the app runs on an emulator from a build made on this Mac.
It has not been on a real phone and is not in Play. The Play Console account
does not exist yet (the owner opens it — see "What only the owner can do").

## The one rule: Android settings are not in `app.json`

An `android` block in `apps/mobile/app.json` changes the **iOS** fingerprint
(measured in phase1221: `41f0fa0a…` → `8dba03e0…` with a package name alone),
and main's OTAs would stop reaching the iOS builds already out. So:

- The settings are in `apps/mobile/app.android.json` — package, version code,
  adaptive icon, blocked permissions, the link filters.
- `scripts/admin/android-app-json.mjs` puts them into `app.json`, with the
  Google Maps key from `~/.config/percho/android-maps-key` and
  `google-services.json` when that file is beside `app.json`.
- A setting that is a **plugin's option** and not a key of the `android` block
  is in that script too (`androidPlugins`): the notification icon and its
  colour (expo-notifications), and the launch screen's colour
  (expo-splash-screen).
- `build-android-local.sh` and `ota-android.sh` call it and put `app.json` back.

The same holds for a new script in `apps/mobile/package.json`, a plugin entry, a
dependency and a profile in `eas.json`: each is a fingerprint source for iOS.
An Android change that needs one of them waits for an iOS store build, and goes
in with it. Check before and after any Android change:

```bash
cd apps/mobile && npx expo-updates fingerprint:generate --platform ios | jq -r .hash
```

When an iOS store build is cut anyway, the block can move into `app.json` for
good and the overlay script goes.

## Building — here, free

```bash
scripts/admin/build-android-local.sh development /tmp/percho-dev.apk    # dev client, for Metro
scripts/admin/build-android-local.sh preview     /tmp/percho.apk        # release code, an APK to install
scripts/admin/build-android-local.sh production  /tmp/percho.aab        # what Play takes
```

Needs on the Mac: `brew install openjdk@17`, `brew install --cask
android-commandlinetools`, then with `sdkmanager
--sdk_root=/opt/homebrew/share/android-commandlinetools`: `platform-tools`,
`emulator`, `platforms;android-36`, `build-tools;36.0.0`, `ndk;27.1.12297006`
and a system image. The first Gradle run is about 11 minutes. A release build
needs more memory than Gradle allows itself (it stopped on `OutOfMemoryError:
Metaspace`); the script sets it.

`versionCode` must go up for every upload to Play. `production` has
`autoIncrement` in `eas.json`: the build takes the number in
`app.android.json`, adds one, builds with that, and writes it into `app.json` —
the copy the script throws away. So **after a production build, write the
number it built with into `app.android.json`** (the log says "Bumping
expo.android.versionCode from 1 to 2"), or the next build makes the same number
again and Play refuses it. The file says the number of the last bundle built:
3 on 2026-12-24 (`percho-1.3.0-build3.aab`; build 2 was made and never uploaded from here).

`expo doctor` fails three checks in every build, iOS's too: `expo-asset` is
not a direct dependency (it is there through `expo`), `expo-constants` is
installed twice, and seven Expo packages are a patch behind. Each is a
dependency change, so a fingerprint change: for an iOS store build.

The emulator: `emulator -avd percho_pixel -no-window -no-audio`. A dev client
opens on `http://10.0.2.2:<port>` (an `adb reverse` is lost when adb restarts);
`adb shell am start -a android.intent.action.VIEW -d "percho://<route>"
co.percho.app` opens a route directly.

## Signing

Expo holds the keystore (made at the first build; `eas credentials` shows it).
It signs every build made here. In Play, that key is only the **upload** key:
Play signs what users install with its own app-signing key. Three places need a
certificate's fingerprint, and each needs **both** keys once the app is in Play:

| Where | What it is for | Fingerprint |
|---|---|---|
| `ANDROID_CERTS` in `apps/web/lib/share/app-links.ts` | the site's links open in the app | SHA-256 |
| the Google Maps key's Android restriction (project `vicinity-498910`, key "Percho Android app - Maps SDK only") | nobody else can use the key | SHA-1 + package |
| the Android OAuth client (Google sign-in) | Google's sheet answers the app | SHA-1 + package |

Read a build's: `apksigner verify --print-certs <apk>`. Play's: Play Console →
Setup → App signing.

## Links into the app

`/.well-known/assetlinks.json` (`androidAssetLinks()`) names the package and
the certificates; the paths are the `intentFilters` in `app.android.json`
(`/watch/`, `/c/`, `/city/`, `/p/`, `/messages/` on `www.percho.co`), kept the
same as the iOS association file's. `app/+native-intent.ts` turns a path into a
route on both platforms. Check on a phone or emulator with the app installed:

```bash
adb shell pm get-app-links co.percho.app          # "verified" for www.percho.co
adb shell am start -a android.intent.action.VIEW -d "https://www.percho.co/c/windward"
```

On the web, an Android phone is offered the full page, not a store, until
`ANDROID_APP_LIVE` in `app-links.ts` is `true`. Turn it on the day the Play
page is public: from then `/app` sends an Android phone to Play (the link's
source as the install referrer's `utm_source`) and a shared film's button says
"Free on Google Play".

## OTA updates

```bash
scripts/admin/ota-android.sh --fingerprint        # the runtime a build from this tree has
scripts/admin/ota-android.sh "<what changed>"     # publish — only on the owner's word
scripts/admin/tag-ota.sh <update-group-id>        # then tag it, as for iOS
```

An Android build's runtime is the fingerprint of the tree **with** the Android
settings in. An update published any other way matches no Android build. That
includes the Android half of a plain `eas update` (it publishes for both
platforms): it is harmless and reaches nobody.

## Push

Android push goes through Firebase Cloud Messaging; iOS goes to Apple
directly. The Firebase project is `percho-28de4` ("Percho", the owner's,
2026-12-24) — a project of its own, not the Google Cloud project
`vicinity-498910` that holds the Maps key and the sign-in clients.

- The Android app is registered there (`co.percho.app`, with the keystore's
  SHA-1 and SHA-256). Its `google-services.json` is in
  `~/.config/percho/google-services.json`; the build and OTA scripts copy it
  beside `app.json` for the call. A build without it has no push and asks for
  nothing.
- The server sends with the service account
  `percho-push-sender@percho-28de4.iam.gserviceaccount.com` (role: Firebase
  Cloud Messaging Admin). Its key is in
  `~/.config/percho/fcm-service-account.json`; `FCM_SERVICE_ACCOUNT` is that
  file in base64 (`base64 < file | tr -d "\\n"`), set in Vercel (Production)
  and, for `picks:notify`, in the Mac mini's environment. Without it the server
  skips Android devices and they get the email, as before.
- `push_devices.platform` takes `android`
  (`20261224090000_push_devices_android.sql`); the channel is `default`,
  "Messages and new homes", importance high — an app cannot change a
  channel's importance once a phone has it.
- A push is a message of **data alone** (`fcmMessage` in
  `apps/web/lib/push/fcm-payload.ts`: `title`, `message`, `channelId`, `path`,
  no `notification` block), and the app draws it itself in every state. With
  a `notification` block Firebase drew it, and a tap on a phone that had put
  the app's process away and kept its task opened the feed: Expo's activity
  drops an intent that arrives while expo-updates is still holding the load.
  A test from the Firebase console is such a message and still does that.
- The small icon is `apps/mobile/assets/notification-icon.png` (white on
  transparent, drawn by `scripts/app-icon/build-notification-icon.sh`), tinted
  `#0E6B57`. With the app open a push sounds as it does closed: Android shows
  no banner for a silent one.
- When Play's app-signing key is known, add its SHA-1 and SHA-256 to the
  Firebase app too.

**Google sign-in on Android is separate and still open**: the app asks for an ID
token for the web client of `vicinity-498910`, and Google answers an Android
app only if an **Android** OAuth client for its package and SHA-1 exists in
that same project. There is no API for making one: Google Cloud console →
project "Percho" (`vicinity-498910`) → APIs & Services → Credentials → Create
credentials → OAuth client ID → Android, package `co.percho.app`, SHA-1
`7A:24:EE:6F:2D:66:E6:92:2C:CA:48:84:91:AD:E0:A7:09:AD:DC:9F` (and a second
client for Play's signing key later). Nothing in the app changes.

## What differs from iOS in the code

- Films: a player's buffer is limited (`lib/media/buffer.ts`) — Android keeps
  it on a heap with a ceiling, and several players are alive at once.
- The back key closes what is on top (`lib/back-key.ts`).
- Menus of more than three lines are a sheet (`components/MenuSheet.tsx`):
  there is no action sheet, and `Alert` holds three buttons.
- A shared link goes as the message (`share-sheet.ts`); a shared **file**
  (Download video) cannot be sent with what is installed and waits for a native
  module, so for an iOS store build.
- No Sign in with Apple (the button hides itself). No Kotlin half of
  `modules/video-shrink` yet: a video is uploaded as shot.
- The library is asked for photos and videos only (`lib/agent/device.ts`), and
  `READ_MEDIA_AUDIO` is blocked in the manifest. So are three the app has no
  use for: `SYSTEM_ALERT_WINDOW` (React Native's debug overlay),
  `USE_BIOMETRIC` and `USE_FINGERPRINT` (expo-secure-store, for items kept
  behind a fingerprint — the app keeps none that way).
- The native launch screen is white, the colour of the launch layer that
  draws the mark over it (on iOS it is still the old paper, from `app.json`).

## Google Play — the listing

Text: the App Store's (`docs/ios-release.md`, "Name" to "Description"), within
Play's limits — title 30, short description 80, full description 4,000.
Short description: `Short films of real Atlanta neighbourhoods, with the
schools and costs that come with them.` No keywords field in Play.

Proposed, the owner's to change:

| Field | Value |
|---|---|
| Category | House & Home |
| Contact email | hello@percho.co |
| Privacy policy | https://www.percho.co/privacy |
| Account deletion URL | https://www.percho.co/privacy (it says how: in the app, or by email) |
| Ads | No |
| App access | Browsing needs no account; give the reviewer the demo client's sign-in for the rest |
| Content rating | questionnaire: no violence, sex, gambling; users can message agents (user interaction: yes) |
| Target audience | 18 and over |

**Data safety** — answer from what the app does now, which is more than the
iOS table of v1.0 says. The table is drawn from the permission texts in
`app.json` and the screens walked on 2026-12-24, not from a line-by-line read
of the code: set it beside `/privacy` and the App Privacy answers of 1.3.0
before signing. The owner signs it. Nothing is sold or used for ads; data is encrypted in transit; deletion can
be requested.

| Data | Collected | Why |
|---|---|---|
| Email address, name, phone (optional) | Yes | Account; a tour request; an agent's card |
| User IDs; a random install id | Yes | Account; analytics |
| Messages in the app | Yes | The conversation with an agent |
| Photos and videos | Yes — only those the person chooses or shoots | A Spotlight, a community's photos, a message |
| Voice recording | Yes — only an agent who records one | A Spotlight's narration |
| Precise location | Yes — while taking photos for a Spotlight, and the place a chosen photo was taken | To name the neighbourhood |
| App interactions, in-app search | Yes | Analytics; ranking the feed |
| Reviews and other content the person writes | Yes | Shown after a person reads them |

**Permissions Play will ask about**: photos and videos (`READ_MEDIA_IMAGES`,
`READ_MEDIA_VIDEO`, `ACCESS_MEDIA_LOCATION`) — the app reads where the chosen
photos were taken. Play's photo and video policy wants apps with occasional use
to take the system picker instead. The Spotlight's "Choose from your photos"
already does; the Contribute page still asks for the library. If the
declaration is refused, the way out is the picker there too, with the place
typed by the person.

Screenshots: phone, 16:9 to 9:16, at least two; the emulator's 1080×2400 is
taken as is (`adb exec-out screencap -p`).

## The first upload, step by step (owner, in Play Console)

The first bundle of a new app has to be uploaded by hand in the browser; the
API takes over only afterwards. The bundle: `~/Desktop/Percho-Android/` on the
Mac mini.

1. **Create app**: name `Percho`, default language English (United States),
   App, Free; accept the declarations.
2. **Testing → Closed testing → Create track** (or the ready "Alpha" track) →
   **Testers**: make an email list with at least 12 Google accounts → save.
3. **Create new release** on that track → let Play manage app signing (the
   default) → upload the `.aab` → release name fills itself → release notes:
   `First Android build of Percho.` → Save → Review release.
4. Play lists what is still missing before it can go out to testers — the
   "Set up your app" tasks: privacy policy, app access (give the demo client's
   sign-in), ads (none), content rating, target audience (18+), data safety,
   category and contact details, the store listing (text and screenshots
   below). Fill them, then **Start rollout to Closed testing**. A first review
   takes from hours to a few days.
5. Send the testers the opt-in link from the Testers tab. Each must open it,
   accept, and install from Play. **The 14 days count from when 12 have opted
   in**, and they have to stay in.
6. From **Setup → App signing**, copy the *App signing key certificate*'s
   SHA-1 and SHA-256 back here: they go into `ANDROID_CERTS`, the Maps key, a
   second Android OAuth client and the Firebase app (see "Signing"). Until
   then, a build installed **from Play** opens no links in the app, shows a
   blank map and cannot sign in with Google; a build installed from the file
   here does all three.
7. After the 14 days: Dashboard → **Apply for production access**, answer the
   questions about the test, then make the production release.

## What only the owner can do

1. **Open the Play Console account** (play.google.com/console, personal, $25,
   identity check). A personal account made after November 2023 must run a
   closed test with **12 testers for 14 days** before it may ask for
   production.
2. **Make the Android OAuth client** for Google sign-in (see "Push" above:
   console, project "Percho", Credentials → OAuth client ID → Android). One
   minute. Firebase itself is done (`percho-28de4`).
3. Create the app in Play Console (package `co.percho.app`), upload the first
   `.aab` to Internal testing, and read Play's app-signing fingerprints back
   for the three places under "Signing".
4. Sign the Data safety form and the content rating.

## Before the first upload

- [ ] The app on a real mid-range phone: the feed for ten minutes, memory
      (`adb shell dumpsys meminfo co.percho.app`), a Spotlight shot and sent.
- [ ] `versionCode` raised; `production` build made here; installs and opens.
- [ ] `adb shell pm get-app-links co.percho.app` says verified.
- [ ] Maps key restricted to the package and both SHA-1s.
- [ ] A push arrives on a real phone; Google sign-in works.
- [ ] `ANDROID_APP_LIVE` still `false` until the Play page is public.
