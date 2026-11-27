# Final pre-launch update (do NOT start until the owner says "start")

Fixes from the owner's phone test:
1. Top bar: phone icon cut off; fit all buttons (store, view, phone) on every phone width.
2. Premium store: "$1,000,000" overflows its card; shrink/wrap long amounts (en + ar).
3. Remove the rings timing mini-game; special moments play automatically (cinematic + confetti) and still count.
4. Problem bubbles and table icons must not move with the camera; keep them fixed on screen so they are easy to tap.
5. Music too repetitive: many more day and party tracks, shuffled playlist, never the same tune twice in a row.

Style overhaul (agreed "polished cute 3D", like the pink isometric venue; 2.0.0 only did part of it):
- Hall: cream / blush-pink walls with white trim, soft pastel floor (no grey tiles), rounder chunky furniture, flowers and greenery by default.
- Characters: cuter proportions (slightly bigger heads, rounder bodies), softer colors.
- Outside: rose hedges, white fences and arches, pastel buildings, soft grass and paths (no grey grid ground).
- Lighting: warm, soft, bright, gentle shadows.
- UI: pastel palette (pink, cream, mint, gold) matching the logo, still readable.

Owner said YES to all launch features:
1. Google In-App Review prompt once after a 90%+ wedding.
2. Google In-App Updates prompt.
3. Share wedding photo (Android share sheet) from the report and Portfolio.
4. Offline earnings from side businesses (capped) with a "Welcome back" popup.
5. One optional daily reminder notification (wedding tomorrow / daily gift), asks permission.
6. Text size option in Settings.
7. Pinch to zoom in the Design Studio.
8. Google Play Games Services: DROPPED for now (owner decision); keep the Save backup code instead.
9. Firebase Crashlytics crash reports (needs the owner's google-services.json).

Deliver: signed .aab (versionName 2.1.0), release notes en/ar in one paste block, updated store screenshots if the look changed, refreshed docs/play web build.

Added by the owner:
- POSTPONED by the owner (do NOT do in this update): French and Spanish languages (whole game: menus, story, couples, problems, requests, reviews, messages, tutorial, store, privacy policy, how-to-install page), with a 4-way language picker on the title screen and in Settings. Play Store listing texts (short + full description) and screenshots in French and Spanish too. Bi tuples [en, ar] in code/data must be extended to 4 languages.

Owner request: make sure pinch zoom is NOT inverted at game start (spread fingers = closer, pinch = farther; same right after starting/continuing a game, during the opening camera flight, in the Design Studio and at night). Add an automated browser test for pinch direction at game start, like the twist test.
