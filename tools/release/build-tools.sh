#!/usr/bin/env bash
# Prints the newest Android build-tools folder (zipalign, apksigner).
set -euo pipefail
sdk=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}
[[ -n "$sdk" ]] || { echo "ANDROID_HOME is not set." >&2; exit 1; }
ls -d "$sdk"/build-tools/* | sort -V | tail -1
