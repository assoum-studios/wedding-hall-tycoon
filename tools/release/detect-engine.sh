#!/usr/bin/env bash
# Prints the engine to build. Usage: detect-engine.sh [auto|capacitor|godot|unity]
set -euo pipefail
choice=${1:-auto}
root=$(cd "$(dirname "$0")/../.." && pwd)
if [[ "$choice" != auto ]]; then
  [[ "$choice" == webview || -d "$root/$choice" ]] || { echo "No $choice/ folder in this repo." >&2; exit 1; }
  echo "$choice"; exit 0
fi
found=()
for e in capacitor godot unity; do [[ -d "$root/$e" ]] && found+=("$e"); done
[[ -f "$root/android/ci/build.sh" && -d "$root/web" ]] && found+=(webview)   # native WebView shell (GAME.md)
if [[ ${#found[@]} -ne 1 ]]; then
  echo "Found engines: ${found[*]:-none}. Keep only your engine's folder, or pick the engine in the workflow form." >&2
  exit 1
fi
echo "${found[0]}"
