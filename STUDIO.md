# Assoum Studios — studio decisions

Every Assoum Studios game starts from this template and follows these rules. A game may only break one with a written reason in its `GAME.md`.

## 1. Template shape
- Shared root: docs, `game.config.json`, `VERSION`, `RELEASE_NOTES.txt`, `store/`, `tools/`, `studio-android/` (shared native Android code), `.github/`.
- Three starters: `capacitor/`, `godot/`, `unity/`. A new game deletes the two it does not use.
- Every starter has a tiny demo screen showing the intro, settings, test ads, save and purchases wired in.
- Capacitor part is built to be dropped into an existing game (see `capacitor/ADOPT.md`). Kanso 2.0.0 adopts it next.
- Unity part copies North Pass's working setup (Unity 6000.3, URP, IL2CPP, ARM64, `.androidlib` plugin, executeMethod build script).

## 2. Docs at the root
- `CLAUDE.md`: session rules. Use Figma when it gives a better design.
- `STUDIO.md`: this file.
- `GAME.md`: the game's plan form (IDs, prices, Play Games, theme, what to save).
- `HANDOFF.md`: open work for the next session.

## 3. Build and release (GitHub Actions, manual buttons only)
Nothing runs automatically: every workflow is `workflow_dispatch` only.
- **Test APK**: app ID ends in `.test`, name "<Game> Test", test ads, signed with a throwaway test key (generated in CI, kept only in the Actions cache), installs beside the store app.
- **Release AAB**: signed with the upload key. Fails if test ad IDs or empty IDs are still in the config.
- **Upload to Play**: choose closed testing or production; release notes come from `RELEASE_NOTES.txt`.
- `VERSION` sets versionName. The build number (versionCode) goes up on every build: it is the number of minutes since 2025-01-01 UTC, so every build on every workflow is higher than the last.
- Each release puts the AAB, a universal APK (made from the AAB, signed with the upload key) and the store listing zip on a GitHub release tagged `v<VERSION>-<build>`.
- Secret names, the same in every repo: `UPLOAD_KEYSTORE_BASE64`, `UPLOAD_KEYSTORE_PASSWORD`, `UPLOAD_KEY_ALIAS`, `UPLOAD_KEY_PASSWORD`, `PLAY_SERVICE_ACCOUNT_JSON`. Never a key file in the repo.
- One upload key per game. Play App Signing on.
- Target SDK follows Play's current requirement: API 36 (set in `game.config.json` → `android.targetSdk`). Check every year before August.
- Unity builds in CI also need Unity's own license secrets (`UNITY_LICENSE`, `UNITY_EMAIL`, `UNITY_PASSWORD`); this is the only exception to the fixed list.

## 4. Ads and consent
- AdMob IDs live in one place: `game.config.json` → `ads`.
- Test ads in every build until the Release AAB. The release button fails if test IDs are still in.
- Rewarded is the main format.
- Interstitial at most once per 3 minutes, never in the first session, never during the tutorial.
- Banner and app-open are off by default.
- Max ad content rating Teen (`T`). Audience 13+ (not child-directed, not under age of consent).
- No mediation.
- Google consent popup (UMP) for European and US states regulations, shown before ads load. Privacy options entry in Settings.

## 5. Play Games
- Play Games Services v2 with automatic sign-in.
- Leaderboards and achievements are read from `game.config.json` → `playGames`.
- Cloud save on (Saved Games). Each game only lists the save keys in `game.config.json` → `save.keys`.
- Achievement icons are 512x512 in the game's own look, never the Google default.

## 6. Analytics
- Firebase Analytics and Crashlytics. One Firebase project per game.
- No tracking before consent where it is required: analytics collection starts disabled and is turned on only after UMP says ads/analytics may run.

## 7. Purchases
- Google Play Billing, with a Restore purchases button.
- Empty price slots in the config: Remove Ads (removes interstitials and banners, rewarded stays), any number of packs, a starter bundle that ends 1 week after first open.
- Offer popups can always be closed and are never forced.
- Paid game mode (`monetization.mode = "paid"`): no ads, no purchases, no consent popup for ads.

## 8. Identity
- Intro with two slots: Assoum Studios logo (about 1.5 s), then the game's logo (about 1.5 s), 3 s at most, skippable after the first launch. Each game designs both animations in its own theme.
- Package `com.assoumstudios.<gamename>`.
- Support `support@assoumstudios.com`. Privacy policy `https://assoumstudios.com/<gamename>/privacy`.
- Credits screen. English only at launch.

## 9. In every game
- Settings: sound, music, vibration, privacy policy, support email, credits, privacy options (consent), restore purchases, more Assoum Studios games (in a quiet spot), next to the game's own settings.
- Rate popup (Google in-app review): never in the first session, at a happy moment the game picks, never again once shown and completed.
- In-app update prompt (flexible update at start).
- Daily reminder notification. Permission asked after some play time (config), never at first launch.
- Themed status bar (notification) icon, adaptive and monochrome app icons.
- Back button works everywhere, pause when minimized, safe areas for notches, tablets supported.
- Games may go online later: do not lock them to offline (keep INTERNET permission, keep save format versioned, keep network code behind one service).

## 10. Store listing kit
- Icon 512x512, feature graphic 1024x500, 8 phone screenshots, 7-inch and 10-inch tablet screenshots, texts, promo video for production only.
- Maximums: title 30 characters, short description 80, full description 4,000, video 30 seconds.
- Keyword research first, then the texts.
- Screenshots are designed marketing images in the game's theme, not raw captures.
- Folder layout and instructions: `store/README.md`.

## 11. Release checklist
See `docs/RELEASE_CHECKLIST.md`: version number, live ad IDs, privacy link, consent messages, test on a small phone.

## 12. Session rules
Copied in `CLAUDE.md`: short replies, no Actions or builds until "start", never commit secrets, commit and push after each part, keep progress docs current, demo screen in each starter.
