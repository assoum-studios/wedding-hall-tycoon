#!/usr/bin/env python3
"""Assoum Studios game config tool. Standard library only.

  check                         validate game.config.json, VERSION and store texts
  check-release                 also fail on test or empty live IDs (Release AAB gate)
  version                       print VERSION_NAME and VERSION_CODE lines
  resolve --variant V           print the resolved config (V = dev | test | release)
  generate --engine E --variant V [--version-code N]
                                write generated files for an engine (capacitor | godot | unity | webview)
"""
import argparse
import datetime as dt
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
CONFIG = ROOT / "game.config.json"

# Google's public AdMob sample IDs. Used for dev and test builds only.
TEST_ADS = {
    "appId": "ca-app-pub-3940256099942544~3347511713",
    "rewarded": "ca-app-pub-3940256099942544/5224354917",
    "interstitial": "ca-app-pub-3940256099942544/1033173712",
    "banner": "ca-app-pub-3940256099942544/9214589741",
    "appOpen": "ca-app-pub-3940256099942544/9257395921",
}
TEST_PUBLISHER = "ca-app-pub-3940256099942544"
BUILD_EPOCH = dt.datetime(2025, 1, 1, tzinfo=dt.timezone.utc)

# Where each engine reads its generated files (all gitignored).
ENGINE_OUT = {
    "capacitor": {"json": "capacitor/src/generated/studio/config.json",
                  "props": "capacitor/android/generated/studio/studio.properties"},
    "godot": {"json": "godot/generated/studio/config.json",
              "props": "godot/android/generated/studio/studio.properties"},
    # Wedding Hall Tycoon: Vite game (web/) inside a native WebView shell (android/). See GAME.md.
    "webview": {"json": "web/src/generated/studio/config.json",
                "props": "android/generated/studio/studio.properties"},
    "unity": {"json": "unity/Assets/StudioKit/Resources/generated/studio/config.json",
              "props": "unity/Assets/Plugins/Android/StudioCore.androidlib/generated/studio/studio.properties"},
}


class ConfigError(Exception):
    pass


def load():
    try:
        return json.loads(CONFIG.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        raise ConfigError(f"game.config.json is not valid JSON: {e}")


def version_name():
    v = (ROOT / "VERSION").read_text(encoding="utf-8").strip()
    if not re.fullmatch(r"\d+\.\d+\.\d+", v):
        raise ConfigError(f"VERSION must look like 1.2.3, found {v!r}")
    return v


def version_code(now=None):
    now = now or dt.datetime.now(dt.timezone.utc)
    return int((now - BUILD_EPOCH).total_seconds() // 60)


def errors_for(cfg, release=False):
    errs = []

    def need(cond, msg):
        if not cond:
            errs.append(msg)

    g = cfg.get("game", {})
    gid = g.get("id", "")
    need(re.fullmatch(r"[a-z][a-z0-9]{1,30}", gid or ""), "game.id: lowercase letters and digits only")
    need(g.get("package") == f"com.assoumstudios.{gid}", f"game.package must be com.assoumstudios.{gid}")
    need(0 < len(g.get("name", "")) <= 30, "game.name: 1 to 30 characters (store title limit)")
    need(g.get("orientation") in ("portrait", "landscape"), "game.orientation: portrait or landscape")
    need(g.get("supportEmail") == "support@assoumstudios.com", "game.supportEmail must be support@assoumstudios.com")
    # Wedding Hall Tycoon keeps its live policy on GitHub Pages (GAME.md, "Exceptions").
    need(g.get("privacyUrl") in (f"https://assoumstudios.com/{gid}/privacy",
                                 "https://assoum-studios.github.io/wedding-hall-tycoon/privacy.html"),
         f"game.privacyUrl must be https://assoumstudios.com/{gid}/privacy")

    a = cfg.get("android", {})
    need(a.get("targetSdk", 0) >= 36, "android.targetSdk must be at least 36 (Play requirement)")
    need(a.get("compileSdk", 0) >= a.get("targetSdk", 0), "android.compileSdk must be >= targetSdk")
    need(21 <= a.get("minSdk", 0) <= a.get("targetSdk", 0), "android.minSdk out of range")

    mode = cfg.get("monetization", {}).get("mode")
    need(mode in ("free", "paid"), "monetization.mode: free or paid")

    i = cfg.get("intro", {})
    need(i.get("studioSeconds", 0) + i.get("gameSeconds", 0) <= i.get("maxSeconds", 3) <= 3,
         "intro: both slots together must fit in maxSeconds, and maxSeconds <= 3")

    ads = cfg.get("ads", {})
    need(ads.get("interstitialMinSeconds", 0) >= 180, "ads.interstitialMinSeconds must be >= 180")
    need(ads.get("maxAdContentRating") in ("G", "PG", "T"), "ads.maxAdContentRating must be T or stricter")
    need(ads.get("tagForChildDirectedTreatment") is False and ads.get("tagForUnderAgeOfConsent") is False,
         "ads: audience is 13+, child-directed and under-age tags stay false")

    b = cfg.get("billing", {})
    ids = [b.get("removeAds", {}).get("productId"), b.get("starterBundle", {}).get("productId")]
    ids += [p.get("productId") for p in b.get("packs", [])]
    ids = [x for x in ids if x]
    need(len(ids) == len(set(ids)), "billing: product IDs must be unique")
    for pid in ids:
        need(re.fullmatch(r"[a-z0-9][a-z0-9._]{0,138}", pid), f"billing: bad product ID {pid!r}")
    need(b.get("starterBundle", {}).get("days", 7) == 7, "billing.starterBundle.days is 7 (studio rule)")

    s = cfg.get("save", {})
    need(isinstance(s.get("keys"), list) and all(isinstance(k, str) and k for k in s["keys"]),
         "save.keys: list of key names to save")

    n = cfg.get("notifications", {})
    need(n.get("askAfterPlayMinutes", 0) >= 1, "notifications.askAfterPlayMinutes must be >= 1 (never at first launch)")
    need(0 <= n.get("hour", -1) <= 23, "notifications.hour: 0..23")

    if release:
        if mode == "free":
            live = ["appId", "rewarded", "interstitial"]
            if ads.get("bannerEnabled"):
                live.append("banner")
            if ads.get("appOpenEnabled"):
                live.append("appOpen")
            for k in live:
                v = ads.get(k, "")
                if not v:
                    errs.append(f"ads.{k} is empty: put the live AdMob ID in game.config.json")
                elif TEST_PUBLISHER in v:
                    errs.append(f"ads.{k} is a Google TEST ID: the Release AAB needs live IDs")
                elif not re.fullmatch(r"ca-app-pub-\d{16}[~/]\d{10}", v):
                    errs.append(f"ads.{k} does not look like an AdMob ID")
        pg = cfg.get("playGames", {})
        if pg.get("enabled"):
            need(re.fullmatch(r"\d{6,}", pg.get("appId", "")), "playGames.appId: numeric Play Games project ID")
            for kind in ("leaderboards", "achievements"):
                for key, val in pg.get(kind, {}).items():
                    need(bool(val), f"playGames.{kind}.{key} is empty")
        need(gid != "templategame", "game.id is still the template's: rename the game")
    return errs


def resolve(cfg, variant, vcode=None):
    r = json.loads(json.dumps(cfg))
    g = r["game"]
    r["build"] = {
        "variant": variant,
        "applicationId": g["package"] + (".test" if variant == "test" else ""),
        "appName": g["name"] + (" Test" if variant == "test" else ""),
        "versionName": version_name(),
        "versionCode": vcode if vcode is not None else version_code(),
        "testAds": variant != "release",
    }
    if variant != "release":
        r["ads"].update(TEST_ADS)
    if r["monetization"]["mode"] == "paid":
        for k in TEST_ADS:
            r["ads"][k] = ""
        r["ads"]["bannerEnabled"] = r["ads"]["appOpenEnabled"] = False
    return r


def properties(r):
    lines = {
        "applicationId": r["build"]["applicationId"],
        "appName": r["build"]["appName"],
        "versionName": r["build"]["versionName"],
        "versionCode": r["build"]["versionCode"],
        "minSdk": r["android"]["minSdk"],
        "compileSdk": r["android"]["compileSdk"],
        "targetSdk": r["android"]["targetSdk"],
        "admobAppId": r["ads"]["appId"] or "",
        "playGamesAppId": r["playGames"].get("appId", "") if r["playGames"].get("enabled") else "",
        "orientation": r["game"]["orientation"],
        "variant": r["build"]["variant"],
    }
    esc = lambda v: str(v).replace("\\", "\\\\").replace("\n", " ")
    return "".join(f"{k}={esc(v)}\n" for k, v in lines.items())


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("check")
    sub.add_parser("check-release")
    sub.add_parser("version")
    rp = sub.add_parser("resolve")
    rp.add_argument("--variant", choices=["dev", "test", "release"], default="dev")
    gp = sub.add_parser("generate")
    gp.add_argument("--engine", choices=sorted(ENGINE_OUT), required=True)
    gp.add_argument("--variant", choices=["dev", "test", "release"], default="dev")
    gp.add_argument("--version-code", type=int)
    args = p.parse_args(argv)

    try:
        cfg = load()
        if args.cmd in ("check", "check-release"):
            errs = errors_for(cfg, release=args.cmd == "check-release")
            version_name()
            sys.path.insert(0, str(ROOT / "tools" / "release"))
            import store_listing  # noqa: E402
            errs += store_listing.check(ROOT / "store")  # full kit: store_listing.py check --strict
            if errs:
                print("Config problems:\n  - " + "\n  - ".join(errs), file=sys.stderr)
                return 1
            print("game.config.json OK" + (" for release" if args.cmd == "check-release" else ""))
        elif args.cmd == "version":
            print(f"VERSION_NAME={version_name()}\nVERSION_CODE={version_code()}")
        elif args.cmd == "resolve":
            print(json.dumps(resolve(cfg, args.variant), indent=2))
        elif args.cmd == "generate":
            if args.variant == "release":
                errs = errors_for(cfg, release=True)
                if errs:
                    print("Release blocked:\n  - " + "\n  - ".join(errs), file=sys.stderr)
                    return 1
            r = resolve(cfg, args.variant, args.version_code)
            out = ENGINE_OUT[args.engine]
            props = properties(r)
            gs = ROOT / ("android/app" if args.engine == "webview" else args.engine) / "google-services.json"
            if args.engine != "capacitor" and gs.exists():
                # Godot/Unity cannot run the google-services Gradle plugin: studio-android turns this file into resources.
                props += f"googleServicesJson={gs.as_posix()}\n"
            for key, text in (("json", json.dumps(r, indent=2) + "\n"), ("props", props)):
                path = ROOT / out[key]
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(text, encoding="utf-8")
                print(f"wrote {out[key]}")
    except ConfigError as e:
        print(str(e), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
