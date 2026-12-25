#!/usr/bin/env bash
# Signs an unsigned (or debug-signed) APK or AAB.
# Usage: sign.sh IN OUT
# Env: SIGN_KEYSTORE (path), SIGN_STORE_PASSWORD, SIGN_KEY_ALIAS, SIGN_KEY_PASSWORD
set -euo pipefail
in=$1; out=$2
: "${SIGN_KEYSTORE:?}" "${SIGN_STORE_PASSWORD:?}" "${SIGN_KEY_ALIAS:?}" "${SIGN_KEY_PASSWORD:?}"
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
cp "$in" "$work/in.zip"
# Drop any earlier signature (engines may sign with a debug key).
zip -q -d "$work/in.zip" 'META-INF/*.SF' 'META-INF/*.RSA' 'META-INF/*.DSA' 'META-INF/*.EC' 'META-INF/SIG-*' 'META-INF/MANIFEST.MF' >/dev/null 2>&1 || true
mkdir -p "$(dirname "$out")"
case "$out" in
  *.aab)
    jarsigner -keystore "$SIGN_KEYSTORE" -storepass:env SIGN_STORE_PASSWORD -keypass:env SIGN_KEY_PASSWORD \
      -sigalg SHA256withRSA -digestalg SHA-256 -signedjar "$out" "$work/in.zip" "$SIGN_KEY_ALIAS" >/dev/null
    jarsigner -verify "$out" | grep -q 'jar verified.'
    ;;
  *.apk)
    bt=$("$(dirname "$0")/build-tools.sh")
    "$bt/zipalign" -f -p 4 "$work/in.zip" "$work/aligned.apk"
    "$bt/apksigner" sign --ks "$SIGN_KEYSTORE" --ks-pass env:SIGN_STORE_PASSWORD \
      --ks-key-alias "$SIGN_KEY_ALIAS" --key-pass env:SIGN_KEY_PASSWORD --out "$out" "$work/aligned.apk"
    "$bt/apksigner" verify "$out"
    ;;
  *) echo "OUT must end in .apk or .aab" >&2; exit 2 ;;
esac
echo "signed $out"
