#!/usr/bin/env bash
# Builds Wedding Hall Tycoon (Vite game in web/ + native WebView shell in android/).
# Usage: android/ci/build.sh apk|aab   (run studio_config.py generate --engine webview first)
# Output: build/out/unsigned.<apk|aab> at the repo root (signed later by tools/release/sign.sh).
set -euo pipefail
FORMAT="${1:?apk or aab}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
test -f "$ROOT/web/src/generated/studio/config.json" || { echo "Run studio_config.py generate --engine webview first" >&2; exit 1; }
cd "$ROOT/web"
npm ci
npm test
npm run build
rm -rf "$ROOT/android/app/src/main/assets/www"
mkdir -p "$ROOT/android/app/src/main/assets"
cp -r dist "$ROOT/android/app/src/main/assets/www"
cd "$ROOT/android"
unset KEYSTORE_FILE   # unsigned here; tools/release/sign.sh signs with the upload key
if [ "$FORMAT" = "apk" ]; then
  gradle --no-daemon assembleRelease
  SRC=app/build/outputs/apk/release/app-release-unsigned.apk
  [ -f "$SRC" ] || SRC=app/build/outputs/apk/release/app-release.apk
else
  gradle --no-daemon bundleRelease
  SRC=app/build/outputs/bundle/release/app-release.aab
fi
mkdir -p "$ROOT/build/out"
cp "$SRC" "$ROOT/build/out/unsigned.$FORMAT"
echo "Built $ROOT/build/out/unsigned.$FORMAT"
