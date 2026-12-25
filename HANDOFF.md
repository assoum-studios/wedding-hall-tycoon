# HANDOFF

## Done
- See PROGRESS.md.

## In progress
- 5b: night HUD/report check, difficulty tuning; then store screenshots and the release.

## How to release (template workflows, all manual)
1. Actions → "2. Release AAB (and optional upload to Play)" (file android.yml), branch claude/cool-hawking-5chf90,
   upload = "closed testing". Signs with UPLOAD_* or the existing KEYSTORE_* secrets; uploading needs PLAY_SERVICE_ACCOUNT_JSON.
   versionCode = minutes since 2025-01-01 (far above the last code 39), versionName from VERSION.
2. "3. Upload to Play" works on its own only after this branch is merged into the default branch.
Local: `python3 tools/config/studio_config.py generate --engine webview` before `npm run dev` to test with the config.

## Waiting on owner
- GitHub secret PLAY_SERVICE_ACCOUNT_JSON (for the upload). Signing secrets already exist (KEYSTORE_*).
- Play Games app ID + IDs for net_worth, first_wedding, five_star_night, second_hall, debt_free, millionaire
  (then set playGames.enabled true in game.config.json). Until then Play Games stays hidden.
- Firebase android/app/google-services.json (owner decides to commit it). Until then analytics/Crashlytics are off.
- AdMob banner unit (optional, banner stays off).

## Notes for the next session
- Keep saves: WebView origin https://appassets.androidplatform.net and localStorage keys whot_*.
- Keep package com.assoumstudios.weddinghalltycoon. Never delete branch claude/serene-bohr-ontoh7 (Pages privacy link).
- No builds/Actions until the owner says "start" (release build + upload already approved in the brief).
