# Release checklist

Tick every line before pressing **2. Release AAB** for production.

- [ ] `VERSION` raised (versionName). Build number rises by itself.
- [ ] `RELEASE_NOTES.txt` written (500 characters max, English).
- [ ] Live AdMob IDs in `game.config.json` → `ads` (the release button fails on test IDs).
- [ ] Play Games IDs, leaderboards and achievements filled in; achievement icons are 512x512 in the game's look.
- [ ] Billing product IDs created in Play Console and active; prices set.
- [ ] Privacy policy live at `https://assoumstudios.com/<gamename>/privacy` and linked in Settings and Play Console.
- [ ] Consent messages published in AdMob → Privacy & messaging (GDPR and US states), and the Privacy options button shows when required.
- [ ] Firebase: `google-services.json` for the app ID (and `.test`) in place; Crashlytics test crash seen once.
- [ ] Data safety form and content rating (Teen max ads, audience 13+) match the game.
- [ ] Target SDK matches Play's current requirement (`android.targetSdk`).
- [ ] Tested on a small phone (≈5", 720p), a large phone with a notch, and a tablet: intro, back button, pause when minimized, settings, rewarded ad, purchase + restore, cloud save on a second device.
- [ ] Store listing kit complete: `python3 tools/release/store_listing.py check --strict` passes.
- [ ] Upload with **3. Upload to Play** → closed testing first, then production.
