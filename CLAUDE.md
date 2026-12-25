# Claude session rules (Assoum Studios)

Read this first in every session. Studio decisions live in `STUDIO.md`; the game's own plan lives in `GAME.md`; open work lives in `HANDOFF.md` (and `docs/TEMPLATE_PROGRESS.md` while the template itself is being built).

## Replies and reading
- Replies of 5 lines or less unless the owner asks for more.
- Read only the files you need. Batch the work into few steps.

## Builds and Actions
- No GitHub Actions runs and no APK or AAB builds until the owner says "start".
- Local checks are fine (config validation, unit tests, type checks, lint).

## Secrets
- Never commit keys, passwords, tokens or keystores (`*.jks`, `*.keystore`, `*.p12`). `google-services.json` is not a secret; commit it only when the owner says so.
- Secrets only live in GitHub repository secrets with these names: `UPLOAD_KEYSTORE_BASE64`, `UPLOAD_KEYSTORE_PASSWORD`, `UPLOAD_KEY_ALIAS`, `UPLOAD_KEY_PASSWORD`, `PLAY_SERVICE_ACCOUNT_JSON`.

## Progress
- Commit and push after each part of the work.
- Keep `HANDOFF.md` (game work) or `docs/TEMPLATE_PROGRESS.md` (template work) up to date so another session can continue.

## Design
- Use Figma (Figma MCP tools) when it gives a better design: intro animations, icons, achievement icons, store screenshots, feature graphic, offer popups.
- Every visual is in the game's own theme (see `GAME.md`). Never ship Google default achievement icons.

## Engines
- A game keeps only its engine's folder (`capacitor/`, `godot/` or `unity/`) plus the shared root files.
- All game settings come from `game.config.json`. Run `python3 tools/config/studio_config.py check` after editing it.
