# Store listing kit

Fill this folder for every release. `python3 tools/release/store_listing.py check --strict` must pass before production; the Release AAB workflow zips this folder onto the GitHub release.

## Order of work
1. **Keyword research first** → `keywords.md` (search Play for the genre, note words top games use, pick 5–10).
2. **Texts** → `text/` using those keywords:
   - `title.txt` — 30 characters max.
   - `short-description.txt` — 80 characters max.
   - `full-description.txt` — 4,000 characters max. Hook first line, features, no keyword stuffing.
3. **Graphics** (designed in the game's theme; use Figma):
   - `graphics/icon-512.png` — 512x512 PNG, 32-bit.
   - `graphics/feature-graphic-1024x500.png` — 1024x500 PNG/JPG, no alpha.
4. **Screenshots** — designed marketing images in the game's theme (caption + framed gameplay), not raw captures:
   - `screenshots/phone/01.png` … `08.png` — 8 images, 9:16 (e.g. 1080x1920) or 16:9 for landscape games.
   - `screenshots/tablet-7/` — 7-inch tablet images (e.g. 1200x1920).
   - `screenshots/tablet-10/` — 10-inch tablet images (e.g. 1600x2560).
5. **Promo video** — production only, 30 seconds max → `video/promo-url.md`.

## Layout
```
store/
  keywords.md
  text/title.txt  short-description.txt  full-description.txt
  graphics/icon-512.png  feature-graphic-1024x500.png
  screenshots/phone/01..08.png  tablet-7/*.png  tablet-10/*.png
  video/promo-url.md
```

## Achievement icons
512x512 PNG per achievement in the game's look (never the Google default). Keep them in `graphics/achievements/<key>.png`.
