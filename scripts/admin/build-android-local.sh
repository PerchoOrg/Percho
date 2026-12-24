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
# The app's Android settings are not in `app.json` (an `android` block there
# changes the iOS fingerprint too): `android-app-json.mjs` puts them in for the
# call, and this puts `app.json` back. See docs/android-release.md.
set -euo pipefail

profile="${1:?usage: build-android-local.sh <profile> <output-file>}"
out="${2:?usage: build-android-local.sh <profile> <output-file>}"
mkdir -p "$(dirname "$out")"
out="$(cd "$(dirname "$out")" && pwd)/$(basename "$out")"

cd "$(dirname "$0")/../../apps/mobile"
scratch="$(mktemp -d)"
cp app.json "$scratch/app.json"
trap 'cp "$scratch/app.json" app.json; rm -rf "$scratch"' EXIT

# Firebase's file for push, kept outside the repo like the Maps key.
if [[ -f "$HOME/.config/percho/google-services.json" && ! -f google-services.json ]]; then
  cp "$HOME/.config/percho/google-services.json" google-services.json
  trap 'cp "$scratch/app.json" app.json; rm -rf "$scratch"; rm -f google-services.json' EXIT
fi
node ../../scripts/admin/android-app-json.mjs

export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home}"
export ANDROID_HOME="${ANDROID_HOME:-/opt/homebrew/share/android-commandlinetools}"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
# See build-ios-local.sh: npx hands apps/mobile/.npmrc's `node-linker=hoisted`
# down to the build's own `pnpm install`.
export npm_config_node_linker=isolated
# A release build runs out of Metaspace on Gradle's own allowance (D8, in
# `:app:mergeExtDexRelease`); a development build does not.
export GRADLE_OPTS="${GRADLE_OPTS:-} -Dorg.gradle.jvmargs=\"-Xmx4096m -XX:MaxMetaspaceSize=1024m\""

nice -n 5 npx --yes eas-cli build --local --platform android \
  --profile "$profile" --non-interactive --output "$out"
