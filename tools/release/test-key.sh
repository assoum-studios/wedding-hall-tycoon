#!/usr/bin/env bash
# Creates the throwaway test signing key if it does not exist yet. Never commit it.
# Usage: test-key.sh DIR   -> DIR/test.p12 (alias "test", password "testtest")
set -euo pipefail
dir=$1
mkdir -p "$dir"
if [[ ! -f "$dir/test.p12" ]]; then
  keytool -genkeypair -keystore "$dir/test.p12" -storetype PKCS12 -storepass testtest \
    -alias test -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Assoum Studios Test Builds, O=Assoum Studios" >/dev/null 2>&1
  echo "Created a new throwaway test key. Uninstall older Test builds once."
fi
echo "Test key SHA-1 (add it to Play Games / Firebase for the .test app if needed):"
keytool -list -v -keystore "$dir/test.p12" -storetype PKCS12 -storepass testtest -alias test 2>/dev/null \
  | awk '/SHA1:/ {print $2}'
