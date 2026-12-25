#!/usr/bin/env bash
# Local compile check of the native Java (no Gradle, no APK): javac against android.jar + library jars.
# Usage: tools/test/javac-check.sh WORK_DIR [extra .java files or dirs...]
# Needs: curl, javac, python3. Downloads Android platform 36 and the libraries once into WORK_DIR.
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
work=$(realpath -m "$1"); shift
sdk=$work/android-sdk
if [[ ! -f $sdk/platforms/android-36/android.jar ]]; then
  mkdir -p "$sdk/cmdline-tools"
  curl -sSfL -o "$work/cmd.zip" https://dl.google.com/android/repository/commandlinetools-linux-13114758_latest.zip
  (cd "$sdk/cmdline-tools" && unzip -q -o "$work/cmd.zip" && rm -rf latest && mv cmdline-tools latest)
  yes | "$sdk/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$sdk" "platforms;android-36" >/dev/null
fi
if [[ ! -d $work/libs ]]; then
  python3 -I "$root/tools/test/maven_resolve.py" "$work/libs" \
    com.google.android.gms:play-services-ads:25.6.0 com.google.android.ump:user-messaging-platform:4.0.0 \
    com.android.billingclient:billing:9.2.1 com.google.android.gms:play-services-games-v2:22.1.0 \
    com.google.firebase:firebase-analytics:23.0.0 com.google.firebase:firebase-crashlytics:20.0.3 \
    com.google.android.play:review:2.0.2 com.google.android.play:app-update:2.1.0 \
    androidx.work:work-runtime:2.12.0 androidx.core:core:1.17.0 "${EXTRA_MAVEN[@]:-}"
fi
kotlin=$(ls /opt/gradle*/lib/kotlin-stdlib-2*.jar 2>/dev/null | head -1 || true)
cp="$sdk/platforms/android-36/android.jar:$(ls "$work"/libs/*.jar | tr '\n' ':')${kotlin}:${EXTRA_CP:-}"
stub=$work/stub/com/assoumstudios/studio; mkdir -p "$stub"
echo 'package com.assoumstudios.studio; public final class R { public static final class drawable { public static final int studio_notification_icon = 0; } }' > "$stub/R.java"
files=$(find "$root/studio-android/src/main/java" "$@" -name '*.java' 2>/dev/null)
rm -rf "$work/out" && mkdir -p "$work/out"
status=0
javac -nowarn -d "$work/out" -cp "$cp" "$stub/R.java" $files > "$work/javac.log" 2>&1 || status=$?
grep -v -E '^Picked up|unknown enum|reason: class file|^Note:|^[0-9]+ warnings?$|warning:' "$work/javac.log" || true
[[ $status -eq 0 ]] || { echo "javac check FAILED"; exit 1; }
echo "javac check OK ($(echo $files | wc -w) files)"
