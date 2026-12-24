#!/usr/bin/env bash
# Build the Android app on this Mac (phase1221). Free, like the iOS one
# (`build-ios-local.sh`). From a checkout with `pnpm install` done:
#
#   scripts/admin/build-android-local.sh development out.apk
#
# Needs a JDK 17 and the Android SDK (`brew install openjdk@17` and
# `brew install --cask android-commandlinetools`, then with
# `--sdk_root=$ANDROID_HOME`: platform-tools, platforms;android-36,
# build-tools;36.0.0, ndk;27.1.12297006) and an `eas login`. The keystore is
# Expo's.
#
# The app's Android settings are in `apps/mobile/app.android.json`, not in
# `app.json`: an `android` block there changes the iOS fingerprint too
# (41f0fa0a… → 8dba03e0… with a package name alone), and main's OTAs would no
# longer reach the iOS builds already out. So the block is put into `app.json`
# for the call only, with the Google Maps key from
# `~/.config/percho/android-maps-key`. It moves into `app.json` for good with
# an iOS store build.
set -euo pipefail

profile="${1:?usage: build-android-local.sh <profile> <output-file>}"
out="${2:?usage: build-android-local.sh <profile> <output-file>}"
mkdir -p "$(dirname "$out")"
out="$(cd "$(dirname "$out")" && pwd)/$(basename "$out")"

cd "$(dirname "$0")/../../apps/mobile"
scratch="$(mktemp -d)"
cp app.json "$scratch/app.json"
trap 'cp "$scratch/app.json" app.json; rm -rf "$scratch"' EXIT

MAPS_KEY_FILE="$HOME/.config/percho/android-maps-key" node -e '
  const fs = require("fs");
  const app = JSON.parse(fs.readFileSync("app.json", "utf8"));
  const android = JSON.parse(fs.readFileSync("app.android.json", "utf8"));
  const apiKey = fs.readFileSync(process.env.MAPS_KEY_FILE, "utf8").trim();
  app.expo.android = { ...android, config: { googleMaps: { apiKey } } };
  fs.writeFileSync("app.json", JSON.stringify(app, null, 2) + "\n");
'

export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home}"
export ANDROID_HOME="${ANDROID_HOME:-/opt/homebrew/share/android-commandlinetools}"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
# See build-ios-local.sh: npx hands apps/mobile/.npmrc's `node-linker=hoisted`
# down to the build's own `pnpm install`.
export npm_config_node_linker=isolated

nice -n 5 npx --yes eas-cli build --local --platform android \
  --profile "$profile" --non-interactive --output "$out"
