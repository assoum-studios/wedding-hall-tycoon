# Start a new game from this template

1. Create the repo from this template (GitHub → Use this template), private.
2. Delete the two engine folders you do not use (`capacitor/`, `godot/`, `unity/`).
3. Fill `GAME.md`, then copy the values into `game.config.json` (game id, name, package, orientation, products, save keys, theme).
4. `python3 tools/config/studio_config.py check` and `... generate --engine <engine>`.
5. Follow the engine's README (`<engine>/README.md`).
6. Firebase: create one project for the game, add Android apps for `<package>` and `<package>.test`, download `google-services.json` into the path the engine README names.
7. Play Console: create the app, Play Games Services project, products; AdMob: app + ad units + Privacy & messaging.
8. Secrets: see `docs/SIGNING.md`.
9. Design the intro (studio + game logo), icons, status bar icon and achievement icons in the game's theme (Figma).
10. Actions: **1. Test APK** to try it; **2. Release AAB** then **3. Upload to Play** when the release checklist passes.
