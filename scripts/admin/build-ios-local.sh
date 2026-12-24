#!/usr/bin/env bash
# Build the iOS app on this Mac instead of on Expo's machines (phase1215).
#
# A cloud build is $2 and the plan's credit covers 22 a month; a local one is
# free. From a checkout with `pnpm install` done:
#
#   scripts/admin/build-ios-local.sh simulator               out.tar.gz
#   scripts/admin/build-ios-local.sh development-testflight  out.ipa
#
# Needs Xcode, CocoaPods and fastlane (`brew install cocoapods fastlane`) and
# an `eas login`. A signed build takes its certificate from Expo's servers.
set -euo pipefail

profile="${1:?usage: build-ios-local.sh <profile> <output-file>}"
out="${2:?usage: build-ios-local.sh <profile> <output-file>}"
mkdir -p "$(dirname "$out")"
out="$(cd "$(dirname "$out")" && pwd)/$(basename "$out")"

cd "$(dirname "$0")/../../apps/mobile"
scratch="$(mktemp -d)"
cp eas.json "$scratch/eas.json"
trap 'cp "$scratch/eas.json" eas.json; rm -rf "$scratch"' EXIT

# eas.json is part of the fingerprint an OTA is matched by: a profile committed
# there would cut main off from the builds already out. So the simulator's is
# added for the call only. Its channel is one nothing is published to.
if [[ "$profile" == simulator ]]; then
  node -e '
    const fs = require("fs");
    const eas = JSON.parse(fs.readFileSync("eas.json", "utf8"));
    eas.build.simulator = {
      channel: "screenshots",
      distribution: "internal",
      environment: "production",
      ios: { simulator: true },
    };
    fs.writeFileSync("eas.json", JSON.stringify(eas, null, "\t") + "\n");
  '
fi

export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
# npx hands apps/mobile/.npmrc's `node-linker=hoisted` down to the build's own
# `pnpm install`; the modules then lie elsewhere than in the cloud and in this
# checkout, and the build stops on a runtime version mismatch.
export npm_config_node_linker=isolated
# CocoaPods refuses a ~/.netrc others can read, and needs nothing from it.
mkdir "$scratch/netrc"
export NETRC="$scratch/netrc"

nice -n 5 npx --yes eas-cli build --local --platform ios \
  --profile "$profile" --non-interactive --output "$out"
