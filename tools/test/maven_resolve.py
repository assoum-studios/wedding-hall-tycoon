#!/usr/bin/env python3
"""Tiny Maven resolver for compile checks: resolves POM deps, downloads jars/aars, extracts classes.jar."""
import os, re, subprocess, sys, zipfile, xml.etree.ElementTree as ET, io, urllib.request
REPOS = ["https://dl.google.com/android/maven2", "https://repo.maven.apache.org/maven2"]
OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
NS = "{http://maven.apache.org/POM/4.0.0}"

def fetch(path):
    for r in REPOS:
        p = subprocess.run(["curl", "-sSfL", "--max-time", "60", f"{r}/{path}"], capture_output=True)
        if p.returncode == 0:
            return p.stdout
    return None

pom_cache = {}
def pom(g, a, v):
    k = (g, a, v)
    if k not in pom_cache:
        data = fetch(f"{g.replace('.', '/')}/{a}/{v}/{a}-{v}.pom")
        pom_cache[k] = ET.fromstring(data) if data else None
    return pom_cache[k]

def t(e, name):
    x = e.find(NS + name)
    return x.text.strip() if x is not None and x.text else None

def props(root):
    d = {}
    pr = root.find(NS + "properties")
    if pr is not None:
        for c in pr:
            d[c.tag.replace(NS, "")] = (c.text or "").strip()
    return d

def clean(v):
    if not v: return v
    m = re.match(r"^\[([^,\]]+)", v)
    return m.group(1) if m else v

seen = {}
queue = [tuple(x.split(":")) for x in sys.argv[2:]]
while queue:
    g, a, v = queue.pop(0)
    if (g, a) in seen: continue
    root = pom(g, a, v)
    if root is None:
        print("no pom", g, a, v); continue
    seen[(g, a)] = v
    packaging = t(root, "packaging") or "jar"
    pp = props(root)
    deps = root.find(NS + "dependencies")
    if deps is not None:
        for d in deps:
            if (t(d, "scope") or "compile") not in ("compile", "runtime"): continue
            if t(d, "optional") == "true": continue
            dg, da, dv = t(d, "groupId"), t(d, "artifactId"), t(d, "version")
            if dv and dv.startswith("${"): dv = pp.get(dv[2:-1])
            if dv: queue.append((dg, da, clean(dv)))
    if packaging == "pom": continue
    base = f"{g.replace('.', '/')}/{a}/{v}/{a}-{v}"
    data = fetch(base + ".aar") if packaging == "aar" else None
    if data is None: data = fetch(base + ".jar")
    if data is None: data = fetch(base + ".aar")
    if data is None:
        print("no binary", g, a, v); continue
    dest = os.path.join(OUT, f"{g}_{a}-{v}.jar")
    if data[:2] == b"PK":
        z = zipfile.ZipFile(io.BytesIO(data))
        if "classes.jar" in z.namelist():
            open(dest, "wb").write(z.read("classes.jar"))
        elif "AndroidManifest.xml" in z.namelist():
            pass
        else:
            open(dest, "wb").write(data)
print(len(seen), "artifacts")
