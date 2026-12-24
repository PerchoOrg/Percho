#!/bin/sh
# Renders Android's small notification icon from notification-icon.svg into
# apps/mobile/assets/notification-icon.png: 96x96 (the largest size Android
# asks for, 24 dp at xxxhdpi), RGBA, white on transparent. Needs Google Chrome
# (headless) and ffmpeg, as build-app-icon.sh does.
#
# Apart from that script on purpose: running it again rewrites icon.png and
# splash-icon.png, and both are sources of the iOS fingerprint.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
out="$here/../../apps/mobile/assets"
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
tmp=$(mktemp -d)
printf '<!doctype html><style>html,body{margin:0;background:transparent}img{display:block;width:768px;height:768px}</style><img src="file://%s">' "$here/notification-icon.svg" > "$tmp/page.html"
"$chrome" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
	--window-size=768,768 --default-background-color=00000000 \
	--screenshot="$tmp/icon.png" "file://$tmp/page.html" 2>/dev/null
ffmpeg -loglevel error -y -i "$tmp/icon.png" -vf scale=96:96:flags=lanczos -pix_fmt rgba "$out/notification-icon.png"
rm -rf "$tmp"
sips -g pixelWidth -g pixelHeight -g hasAlpha "$out/notification-icon.png"
