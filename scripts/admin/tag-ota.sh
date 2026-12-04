#!/usr/bin/env bash
# Record the exact source of an OTA (phase671).
#
# Run from the checkout an OTA was just published from, with the update
# group `eas update` printed:
#
#   scripts/admin/tag-ota.sh <group-id>
#
# It commits the working tree AS IT IS — the recipe's app.json, a narrow
# OTA's extra files — to a commit of its own (HEAD as parent, nothing on any
# branch moves, the real index is untouched) and pushes it as the tag
# `ota/<group-id>`. `scripts/admin/ota-status.ts` then compares main with
# exactly what the store app runs; without the tag it only has the commit EAS
# recorded, which for a narrow OTA is its base.
set -euo pipefail

group="${1:?usage: tag-ota.sh <update-group-id>}"
[[ "$group" =~ ^[0-9a-f-]{36}$ ]] || { echo "not an update group id: $group" >&2; exit 1; }

index="$(mktemp)"
trap 'rm -f "$index"' EXIT
export GIT_INDEX_FILE="$index"
git read-tree HEAD
git add -A
tree="$(git write-tree)"
unset GIT_INDEX_FILE

commit="$(git -c user.name=percho-ota -c user.email=noreply@percho.co \
  commit-tree "$tree" -p HEAD -m "OTA $group")"
git tag "ota/$group" "$commit"
git push -q origin "refs/tags/ota/$group"
echo "ota/$group → $commit"
