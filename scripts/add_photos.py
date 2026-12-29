"""Add Carl's own match photos to the site.

Usage:
    python scripts/add_photos.py MATCH-000393 path/to/IMG_5207.jpeg path/to/IMG_5208.jpeg ...
    python scripts/add_photos.py MATCH-000393 path/to/folder        (every .jpg/.jpeg/.png/.heic in it)
    python scripts/add_photos.py --inbox [photos-inbox]             (match photos to games by date)

Inbox mode: drop photos in the photos-inbox folder (it is not uploaded to GitHub), either
  - in a sub-folder named by the date of the game, e.g. photos-inbox/2026-12-19/ or
    photos-inbox/2026-12-19 Bournemouth/ (anything after the date is just a label), or
  - loose in photos-inbox/ itself, if the photos still carry the date they were taken
    (straight off the phone or camera; copies sent through chat apps usually lose it).
Each photo goes to the game I logged on that date. If two games were on the same day, add a
team name to the folder (photos-inbox/2026-12-19 Bournemouth) to pick one. Photos that
match nothing are left where they are and listed; added ones move to photos-inbox/_added/.

Each photo is turned the right way up, shrunk to a web size (1280px on the long side)
plus a small thumbnail (400px), saved as WebP (about 20% smaller than JPEG) without its EXIF data (no GPS/phone details)
to assets/photos/<match id>/, and listed in data/photos.json, which the match page,
ground page and match lists read. Photos keep the order given (folders: file-name order,
which for phone photos is the order taken). Running it again for the same match adds
the new photos after the existing ones and skips any file already added.
"""
import json
import re
import sys
from pathlib import Path

from PIL import Image, ImageOps

try:  # iPhone HEIC photos, if pillow-heif is installed
    from pillow_heif import register_heif_opener

    register_heif_opener()
except ImportError:
    pass

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "photos.json"
FULL, THUMB = 1280, 400
EXTS = {".jpg", ".jpeg", ".png", ".heic", ".heif", ".webp"}


def add_files(db, mid, files):
    photos = db.setdefault("matches", {}).setdefault(mid, [])
    done = {p.get("from") for p in photos}
    out = ROOT / "assets" / "photos" / mid
    out.mkdir(parents=True, exist_ok=True)
    # Carry on from the highest number used, so a removed photo's gap never overwrites another.
    n = max((int(Path(p["src"].split("?")[0]).stem) for p in photos), default=0)
    added = []
    for f in files:
        if f.name in done:
            print("skip (already added):", f.name)
            continue
        n += 1
        im = ImageOps.exif_transpose(Image.open(f)).convert("RGB")
        big = im.copy()
        big.thumbnail((FULL, FULL), Image.LANCZOS)
        big.save(out / f"{n:02d}.webp", "WEBP", quality=72, method=6)
        sm = im.copy()
        if sm.width > 2 * sm.height:  # panorama: use the middle, or the small picture is a blurry strip
            sm = ImageOps.fit(sm, (THUMB, THUMB * 3 // 4), Image.LANCZOS)
        sm.thumbnail((THUMB, THUMB), Image.LANCZOS)
        sm.save(out / f"{n:02d}-t.webp", "WEBP", quality=70, method=6)
        photos.append({"src": f"assets/photos/{mid}/{n:02d}.webp", "thumb": f"assets/photos/{mid}/{n:02d}-t.webp", "from": f.name})
        added.append(f)
        print(f"{mid} {n:02d}.webp  <- {f.name}")
    print(f"{len(photos)} photos for {mid}")
    return added


def taken_on(f):
    """Date the photo was taken (YYYY-MM-DD) from its EXIF, or None."""
    try:
        ex = Image.open(f).getexif()
        raw = ex.get_ifd(0x8769).get(36867) or ex.get(306)  # DateTimeOriginal, else DateTime
        return raw[:10].replace(":", "-") if raw else None
    except Exception:
        return None


def inbox(folder):
    games = json.loads((ROOT / "data" / "football.json").read_text(encoding="utf-8"))["matches"]
    by_day = {}
    for m in games:
        by_day.setdefault(m["iso"], []).append(m)

    def pick(day, label=""):
        ms = by_day.get(day, [])
        if len(ms) > 1 and label:
            words = [w for w in label.lower().split() if len(w) > 2]
            ms = [m for m in ms if any(w in (m["home"] + " " + m["away"]).lower() for w in words)]
        return ms

    jobs, left = {}, []
    for f in sorted(folder.iterdir()):
        if f.name.startswith(("_", ".")):
            continue
        if f.is_dir():
            m = re.match(r"(\d{4}-\d{2}-\d{2})\s*(.*)", f.name)
            pics = sorted(x for x in f.iterdir() if x.suffix.lower() in EXTS)
            ms = pick(m.group(1), m.group(2)) if m else []
            if len(ms) == 1:
                jobs.setdefault(ms[0]["id"], []).extend(pics)
            else:
                why = "folder name doesn't start with a date (YYYY-MM-DD)" if not m else ("no game logged on that date" if not ms else "more than one game that day: add a team name to the folder")
                left.append((f.name + "/", why))
        elif f.suffix.lower() in EXTS:
            day = taken_on(f)
            ms = pick(day) if day else []
            if len(ms) == 1:
                jobs.setdefault(ms[0]["id"], []).append(f)
            else:
                left.append((f.name, "no date in the photo" if not day else f"taken {day}: " + ("no game logged that day" if not ms else "two games that day, put it in a dated folder with a team name")))
    db = load()
    done_dir = folder / "_added"
    for mid, files in sorted(jobs.items()):
        m = next(x for x in games if x["id"] == mid)
        print(f"\n{m['date']}  {m['home']} {m['hs']}-{m['as']} {m['away']}")
        for f in add_files(db, mid, files):
            dest = done_dir / f.parent.relative_to(folder) / f.name
            dest.parent.mkdir(parents=True, exist_ok=True)
            f.rename(dest)
    for d in folder.iterdir():
        if d.is_dir() and not d.name.startswith("_") and not any(d.iterdir()):
            d.rmdir()
    save(db)
    if left:
        print("\nNot added (left in the inbox):")
        for name, why in left:
            print(f"  {name}: {why}")


def load():
    db = json.loads(DATA.read_text(encoding="utf-8")) if DATA.exists() else {}
    db.setdefault("note", "Carl's own match photos: match id -> list of {src, thumb, from}. Made by scripts/add_photos.py; add a \"caption\" by hand if wanted.")
    return db


def save(db):
    db["matches"] = dict(sorted(db.get("matches", {}).items()))
    DATA.write_text(json.dumps(db, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    size = sum(p.stat().st_size for p in (ROOT / "assets" / "photos").rglob("*") if p.is_file())
    print(f"All match photos now {size / 1e6:.1f} MB")


def main():
    if len(sys.argv) >= 2 and sys.argv[1] == "--inbox":
        folder = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / "photos-inbox"
        if not folder.is_dir():
            sys.exit(f"No inbox folder at {folder}")
        return inbox(folder)
    if len(sys.argv) < 3 or not sys.argv[1].startswith("MATCH-"):
        sys.exit(__doc__)
    files = []
    for a in sys.argv[2:]:
        p = Path(a)
        files += sorted(x for x in p.iterdir() if x.suffix.lower() in EXTS) if p.is_dir() else [p]
    db = load()
    add_files(db, sys.argv[1], files)
    save(db)


if __name__ == "__main__":
    main()
