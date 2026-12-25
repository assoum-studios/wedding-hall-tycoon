#!/usr/bin/env bash
# Builds a universal APK from a signed AAB with bundletool, signed with the same key.
# Usage: universal-apk.sh IN.aab OUT.apk   (same SIGN_* env as sign.sh)
set -euo pipefail
aab=$1; out=$2
BUNDLETOOL_VERSION=1.18.1
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
curl -sSfL -o "$work/bundletool.jar" \
  "https://github.com/google/bundletool/releases/download/$BUNDLETOOL_VERSION/bundletool-all-$BUNDLETOOL_VERSION.jar"
java -jar "$work/bundletool.jar" build-apks --mode=universal --bundle="$aab" --output="$work/app.apks" \
  --ks="$SIGN_KEYSTORE" --ks-pass="pass:$SIGN_STORE_PASSWORD" --ks-key-alias="$SIGN_KEY_ALIAS" \
  --key-pass="pass:$SIGN_KEY_PASSWORD"
unzip -q -p "$work/app.apks" universal.apk > "$out"
echo "wrote $out"
