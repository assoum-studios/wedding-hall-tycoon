# Wedding Hall Tycoon 2.1.0 — full review (Dec 2026)

Played in Chromium (Playwright) at phone 412x915 (English) and tablet 1280x800 (Arabic), plus the 30-day
bot playthroughs on every difficulty and the 200-day stress run (`npm test`, all green). Worst first.

## 1. Release and store blockers
1. **Every push starts a build.** `.github/workflows/android.yml` runs on `push` to any branch. Must be manual only.
2. **Template missing.** No studio intro, no credits screen, no Play Games (achievements, cloud save), no Firebase
   crash reports or analytics, no `game.config.json`; ad unit IDs and product IDs are hard-coded in Java.
3. **Upload key secret names differ from the studio standard** (`KEYSTORE_*` here, `UPLOAD_KEYSTORE_*` in the
   template). The release workflow must accept both, so the same key keeps signing.
4. **Developer cheat code still shipped.** `core/cheats.ts` and the cheat box in Settings are switched off by a flag
   but still inside the bundle (codes readable in the JS). Remove from the app build.
5. **versionCode = Actions run number (39).** Fine today, but the template's minutes-since-2025 scheme is safer
   (every build on every workflow is higher).

## 2. Screens that look broken
1. **Tutorial bubble covers windows.** On phones Nadia's bubble sits on the invoice/plan header and its close button;
   during the first wedding night it covers the lower half of the hall where problem bubbles appear.
2. **Windows cut off on short screens.** Arabic tablet 1280x800: the invoice's Send/Cancel row is clipped at the bottom.
3. **Client meeting camera** shows the backs of the couple's heads; the owner is hidden behind them on phones.
4. **Rain falls inside the hall.** Weather streaks are drawn around the camera, and the hall is a roofless cut-away,
   so rain lines cross the dance floor and tables.
5. **Night HUD crowding** (phone): speed and Skip buttons stack on top of the phase bar labels.

## 3. UI identity
- The 2.1 interface is generic "mobile game candy": blue/pink gradient pills, the same rounded cream panel for
  every window. Nothing says *wedding business*. It does not use the strongest material the theme offers:
  invitation cards, contracts, seating charts, wax seals, a planner's binder, gold foil.
- Icons are mixed (emoji + SVG). Fonts: Lilita One / Lalezar are bubbly; no elegant display face.

## 4. Economy and progression
1. **Difficulty barely changes the outcome.** Day 30 money: relaxed ~$38k, normal ~$37k, hard ~$30k. Legend is
   the only real step. Hard should squeeze margins more (higher costs/expectations).
2. **Late-game money piles up**: $27M by day 200 with nothing big to spend it on (stress run). Needs prestige
   sinks (more expensive hall tiers/research) — logged for the next content update, not this release.
3. **Cash packs are huge**: $100k for $0.99 is ~3x what a player has on day 30. Kept (players already bought them),
   but no pack is pushed in the first session.

## 5. Ads, purchases, sound, performance, saves
- Ads: rewarded optional, interstitial ≥3 in-game days and ≥4 min apart, never in the first 3 days. Good. UMP consent
  present with a privacy options entry. Banner still waiting for an ad unit ID (stays hidden while blank).
- Purchases: restore works, one-time products re-sync into each save. Good.
- Sound: synthesised sfx + music; fine. No separate music/sfx toggles in a quick spot (in Settings only).
- Performance: one 1.0 MB JS bundle; auto quality picks "smooth" on weak GPUs. Weather is one draw call. OK for
  mid-range phones.
- Saves: localStorage on `appassets.androidplatform.net`, 3 slots, save version 1. **Keep that origin and the
  `whot_*` keys** or players lose their halls. No cloud backup yet (template's Saved Games adds it).

## 6. Smaller things
- Starter-offer flag, rating prompt and reminder flags all in localStorage: fine.
- Arabic: all strings present (i18n test). Numbers stay Western digits — consistent.
- Wedding length setting exists but is buried.
