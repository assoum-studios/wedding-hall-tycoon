# GAME PLAN — Wedding Hall Tycoon

All IDs live in `game.config.json`; check them with `python3 tools/config/studio_config.py check` (and `check-release`).

## Basics
| Field | Value |
|---|---|
| Game name | Wedding Hall Tycoon |
| Short game id | weddinghalltycoon |
| Package | com.assoumstudios.weddinghalltycoon (kept from 1.x: live app) |
| Engine | webview: Vite + three.js game in `web/`, native Android WebView shell in `android/` (see Exceptions) |
| Orientation | both (portrait phones, landscape tablets); config says portrait only because the field allows one value |
| Monetization | free (ads + purchases) |
| Privacy policy | https://assoum-studios.github.io/wedding-hall-tycoon/privacy.html |
| Support | support@assoumstudios.com |
| Languages | English, Arabic (RTL) |

## AdMob
| Slot | ID |
|---|---|
| App ID | ca-app-pub-9264992960554966~7841706150 |
| Rewarded | ca-app-pub-9264992960554966/1052936526 |
| Interstitial | ca-app-pub-9264992960554966/6825631245 |
| Banner | waiting for an ad unit ID (store/next-update.md); off |
| App open | not used |

Rewarded ads (all optional): double the night's profit, double the away earnings, office bonus cards (one per kind per day), speed up research.
Interstitial: only after a wedding report, never before day 3, at most one per 3 in-game days, studio floor of 4 real minutes, never in the first session or the tutorial, never after Remove Ads / Starter Bundle.

## Purchases
| Product ID | Price | What it gives |
|---|---|---|
| remove_ads | 0.99 | No interstitials. Rewarded stays. |
| starter_bundle | 1.99 | No interstitials + $200,000 + Luxury Decor Pack |
| cash_small | 0.99 | $100,000 (consumable) |
| cash_medium | 1.99 | $200,000 (consumable) |
| cash_large | 4.99 | $1,000,000 (consumable) |
| luxury_decor_pack | 0.99 | Premium decor set |
| owner_style_pack | 0.99 | 4 outfits + 3 cars |

Owned products are mirrored in localStorage `whot_owned`; cash bought with no save open waits in `whot_pending_cash`.

## Play Games Services
Disabled (`playGames.enabled: false`) until the owner creates the Play Games project. The release gate refuses blank IDs, and the game hides every Play Games button while the app ID is blank.
| Key in code | Kind | How to unlock |
|---|---|---|
| net_worth | leaderboard | cash on hand after each wedding |
| first_wedding | achievement | finish your first wedding night |
| five_star_night | achievement | a perfect night |
| second_hall | achievement | own two halls |
| debt_free | achievement | no loans after five weddings |
| millionaire | achievement | $1,000,000 cash |

## Saves
Saves stay in WebView localStorage on `https://appassets.androidplatform.net` under `whot_save_0..2`, `whot_owned`, `whot_lang`, `whot_quality` and other `whot_*` flags. **Never change the origin or the keys**: that would wipe every player's progress. Cloud save keys (when Play Games is on): `whot_save_0..2`, `whot_owned`.

## Theme — "The Planner's Desk"
- Every window is a piece of the wedding planner's stationery: invitation-card modals with a foil double frame, wax-seal close buttons, binder tabs, place-card stats, rubber stamps, ribbon buttons, notecard toasts, Nadia's lined notepaper.
- Colors: paper #fbf7ef, ink #2b2233, wine #7e1f3a, foil gold #b98e3e, sage #557a5a.
- Fonts: Playfair Display (titles), Oswald (labels), Nunito (body); Amiri and Cairo for Arabic.
- Intro: Assoum Studios logo 1.4 s, then the game logo 1.35 s, gone by 3 s; tap skips after the first launch.

## Rate popup and reminders
- Rate popup: the game's own happy-moment check (after great nights) through NativeExtras.requestReview.
- Daily reminder: the game's own localized reminder (English/Arabic) through NativeExtras, so `notifications.dailyReminder` is false in the config.

## Firebase
| Field | Value |
|---|---|
| google-services.json | not added yet: analytics and Crashlytics stay off until `android/app/google-services.json` exists (owner's call to commit) |

## Exceptions to STUDIO.md (with reason)
- **Engine "webview" instead of Capacitor.** The game shipped 1.x/2.x on its own WebView shell. Moving to Capacitor would change the page origin and erase every player's saves. The shell talks to studio-android through `StudioBridge.java` (same JSON bridge as the Capacitor plugin). `tools/config/studio_config.py` and `tools/release/detect-engine.sh` know this engine; it builds with `android/ci/build.sh`.
- **minSdk 26** (was already 26; WebGL 2 needs it).
- **allowBackup stays true.** Local saves are the only copy until Play Games cloud save is set up; Android backup protects them.
- **Privacy URL on GitHub Pages** (docs/privacy.html on branch claude/serene-bohr-ontoh7). The config check accepts this URL for this game only.
- **Signing secrets.** The upload key was stored as KEYSTORE_BASE64 / KEYSTORE_PASSWORD / KEY_ALIAS / KEY_PASSWORD before the template. The release workflow uses the UPLOAD_* names and falls back to these.
- **Reminder and review** stay in the game's NativeExtras (Arabic text, wedding-night happy moments).
- **Release workflow file is `android.yml`** (template: release-aab.yml). The repo's default branch is claude/serene-bohr-ontoh7, and GitHub only lets Actions start workflows it registered from there; android.yml is the registered path. It builds the signed AAB and, with "upload: closed testing", uploads it to the Play closed track (alpha). Once this branch is merged into the default branch, "3. Upload to Play" also works on its own.
