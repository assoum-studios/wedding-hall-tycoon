#!/usr/bin/env bash
# Writes Play "what's new" files from RELEASE_NOTES.txt. Usage: release-notes.sh OUT_DIR
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
notes=$(sed -e 's/[[:space:]]*$//' "$root/RELEASE_NOTES.txt")
[[ -n "$notes" ]] || { echo "RELEASE_NOTES.txt is empty." >&2; exit 1; }
(( ${#notes} <= 500 )) || { echo "RELEASE_NOTES.txt is ${#notes} characters; Play allows 500." >&2; exit 1; }
mkdir -p "$1"
printf '%s\n' "$notes" > "$1/whatsnew-en-US"
# Arabic (this game ships English + Arabic): RELEASE_NOTES.ar.txt, same 500-character limit.
if [[ -f "$root/RELEASE_NOTES.ar.txt" ]]; then
  ar=$(sed -e 's/[[:space:]]*$//' "$root/RELEASE_NOTES.ar.txt")
  n=$(printf '%s' "$ar" | python3 -c 'import sys; print(len(sys.stdin.buffer.read().decode("utf-8")))')
  (( n <= 500 )) || { echo "RELEASE_NOTES.ar.txt is $n characters; Play allows 500." >&2; exit 1; }
  printf '%s\n' "$ar" > "$1/whatsnew-ar"
fi
