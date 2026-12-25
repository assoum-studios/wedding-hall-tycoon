#!/usr/bin/env python3
"""Checks the store listing kit in store/ against Play's limits. Standard library only.

  python3 tools/release/store_listing.py check [--strict]
  python3 tools/release/store_listing.py zip OUT.zip
"""
import pathlib
import struct
import sys
import zipfile

LIMITS = {"title.txt": 30, "short-description.txt": 80, "full-description.txt": 4000}
IMAGES = {
    "graphics/icon-512.png": (512, 512),
    "graphics/feature-graphic-1024x500.png": (1024, 500),
}
SHOTS = {"screenshots/phone": 8, "screenshots/tablet-7": 1, "screenshots/tablet-10": 1}


def png_size(path):
    with open(path, "rb") as f:
        head = f.read(24)
    if head[:8] != b"\x89PNG\r\n\x1a\n":
        return None
    return struct.unpack(">II", head[16:24])


def check(store, strict=False):
    store = pathlib.Path(store)
    errs = []
    for name, limit in LIMITS.items():
        f = store / "text" / name
        if not f.exists():
            errs.append(f"store/text/{name} is missing")
            continue
        text = f.read_text(encoding="utf-8").strip()
        if len(text) > limit:
            errs.append(f"store/text/{name}: {len(text)} characters, maximum {limit}")
        if strict and (not text or text.startswith("TODO")):
            errs.append(f"store/text/{name} is not written yet")
    if not strict:
        return errs
    for rel, size in IMAGES.items():
        f = store / rel
        if not f.exists():
            errs.append(f"store/{rel} is missing")
        elif png_size(f) != size:
            errs.append(f"store/{rel} must be a {size[0]}x{size[1]} PNG")
    for rel, minimum in SHOTS.items():
        found = sorted(p for p in (store / rel).glob("*") if p.suffix.lower() in (".png", ".jpg", ".jpeg"))
        if len(found) < minimum:
            errs.append(f"store/{rel}: {len(found)} images, need {minimum}")
    if not (store / "keywords.md").read_text(encoding="utf-8").strip().replace("TODO", ""):
        errs.append("store/keywords.md: do the keyword research first")
    return errs


def make_zip(store, out):
    store = pathlib.Path(store)
    out = pathlib.Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for p in sorted(store.rglob("*")):
            if p.is_file() and p.name != ".gitkeep":
                z.write(p, p.relative_to(store.parent))
    print(f"wrote {out}")


if __name__ == "__main__":
    root = pathlib.Path(__file__).resolve().parents[2]
    if len(sys.argv) >= 2 and sys.argv[1] == "check":
        problems = check(root / "store", strict="--strict" in sys.argv)
        print("\n".join(problems) or "store listing OK")
        sys.exit(1 if problems else 0)
    if len(sys.argv) == 3 and sys.argv[1] == "zip":
        make_zip(root / "store", sys.argv[2])
        sys.exit(0)
    print(__doc__)
    sys.exit(2)
