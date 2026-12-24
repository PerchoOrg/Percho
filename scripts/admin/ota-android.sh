#!/usr/bin/env bash
# Publish an OTA to the Android app (phase1232). Like an iOS one it is a
# release to every user: only on the owner's word.
#
#   scripts/admin/ota-android.sh "<what changed>"            # publish
#   scripts/admin/ota-android.sh --fingerprint               # only say the runtime
#
# An Android build's runtime is the fingerprint of the tree WITH the Android
# settings in `app.json` (`android-app-json.mjs`), so an update has to be
# published the same way or no build takes it. `eas update` without
# `--platform` publishes for Android too, from a tree without the settings:
# that update matches no build and does no harm, and is not this.
#
# Afterwards tag it as an iOS one is tagged: `scripts/admin/tag-ota.sh <group>`.
set -euo pipefail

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

if [[ "${1:-}" == --fingerprint ]]; then
  npx expo-updates fingerprint:generate --platform android 2>/dev/null |
    node -e 'let s="";process.stdin.on("data",(d)=>(s+=d)).on("end",()=>console.log(JSON.parse(s).hash))'
  exit 0
fi

message="${1:?usage: ota-android.sh \"<what changed>\" | --fingerprint}"
npx --yes eas-cli update --platform android --channel production \
  --environment production --message "$message" --non-interactive
