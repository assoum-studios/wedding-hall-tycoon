#!/usr/bin/env bash
# Creates a new upload key for ONE game (adapted from North Pass). Run outside any git checkout.
# Usage: UPLOAD_KEYSTORE_PASSWORD=... UPLOAD_KEY_ALIAS=<gamename>-upload create-upload-key.sh NEW_DIR
set -euo pipefail
umask 077
[[ $# -eq 1 ]] || { echo "Usage: $0 NEW_DIRECTORY_OUTSIDE_THE_REPOSITORY" >&2; exit 2; }
dir=$(realpath -m -- "$1")
if git -C "$(dirname "$dir")" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "Choose a location outside every git checkout." >&2; exit 2
fi
: "${UPLOAD_KEYSTORE_PASSWORD:?Set a random password of 32+ printable characters}"
: "${UPLOAD_KEY_ALIAS:?Set the key alias, e.g. mygame-upload}"
(export LC_ALL=C; [[ "$UPLOAD_KEYSTORE_PASSWORD" =~ ^[!-~]{32,}$ ]]) || { echo "Password: 32+ printable characters, no spaces." >&2; exit 2; }
mkdir -- "$dir"
keytool -genkeypair -keystore "$dir/upload.p12" -storetype PKCS12 -storepass:env UPLOAD_KEYSTORE_PASSWORD \
  -alias "$UPLOAD_KEY_ALIAS" -keyalg RSA -keysize 3072 -validity 10000 \
  -dname "CN=Assoum Studios Upload, O=Assoum Studios"
keytool -exportcert -rfc -keystore "$dir/upload.p12" -storetype PKCS12 -storepass:env UPLOAD_KEYSTORE_PASSWORD \
  -alias "$UPLOAD_KEY_ALIAS" -file "$dir/upload-certificate.pem"
base64 -w0 < "$dir/upload.p12" > "$dir/upload-base64.txt"
echo "Done. UPLOAD_KEYSTORE_BASE64 = contents of upload-base64.txt; UPLOAD_KEY_PASSWORD = same as UPLOAD_KEYSTORE_PASSWORD (PKCS12)."
