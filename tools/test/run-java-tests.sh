#!/usr/bin/env bash
# Runs the pure-Java studio policy tests without the Android SDK (local check).
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
cp=${JUNIT_CP:-$(ls /opt/gradle*/lib/junit-4*.jar | head -1):$(ls /opt/gradle*/lib/hamcrest-core-*.jar | head -1)}
out=$(mktemp -d); trap 'rm -rf "$out"' EXIT
src=$root/studio-android/src
javac -d "$out" -cp "$cp" "$src/main/java/com/assoumstudios/studio/Policy.java" "$src/test/java/com/assoumstudios/studio/PolicyTest.java"
java -cp "$out:$cp" org.junit.runner.JUnitCore com.assoumstudios.studio.PolicyTest
