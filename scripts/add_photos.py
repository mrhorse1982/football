"""Add Carl's own match photos to the site.

Usage:
    python scripts/add_photos.py MATCH-000393 path/to/IMG_5207.jpeg path/to/IMG_5208.jpeg ...
    python scripts/add_photos.py MATCH-000393 path/to/folder        (every .jpg/.jpeg/.png/.heic in it)

Each photo is turned the right way up, shrunk to a web size (1280px on the long side)
plus a small thumbnail (400px), saved without its EXIF data (no GPS/phone details)
to assets/photos/<match id>/, and listed in data/photos.json, which the match page,
ground page and match lists read. Photos keep the order given (folders: file-name order,
which for phone photos is the order taken). Running it again for the same match adds
the new photos after the existing ones and skips any file already added.
"""
import json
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


def main():
    if len(sys.argv) < 3 or not sys.argv[1].startswith("MATCH-"):
        sys.exit(__doc__)
    mid = sys.argv[1]
    files = []
    for a in sys.argv[2:]:
        p = Path(a)
        files += sorted(x for x in p.iterdir() if x.suffix.lower() in EXTS) if p.is_dir() else [p]
    db = json.loads(DATA.read_text(encoding="utf-8")) if DATA.exists() else {}
    db.setdefault("note", "Carl's own match photos: match id -> list of {src, thumb, from}. Made by scripts/add_photos.py; add a \"caption\" by hand if wanted.")
    photos = db.setdefault("matches", {}).setdefault(mid, [])
    done = {p.get("from") for p in photos}
    out = ROOT / "assets" / "photos" / mid
    out.mkdir(parents=True, exist_ok=True)
    n = len(photos)
    for f in files:
        if f.name in done:
            print("skip (already added):", f.name)
            continue
        n += 1
        im = ImageOps.exif_transpose(Image.open(f)).convert("RGB")
        big = im.copy()
        big.thumbnail((FULL, FULL), Image.LANCZOS)
        big.save(out / f"{n:02d}.jpg", "JPEG", quality=74, optimize=True, progressive=True)
        sm = im.copy()
        sm.thumbnail((THUMB, THUMB), Image.LANCZOS)
        sm.save(out / f"{n:02d}-t.jpg", "JPEG", quality=70, optimize=True)
        photos.append({"src": f"assets/photos/{mid}/{n:02d}.jpg", "thumb": f"assets/photos/{mid}/{n:02d}-t.jpg", "from": f.name})
        print(f"{mid} {n:02d}.jpg  <- {f.name}")
    db["matches"] = dict(sorted(db["matches"].items()))
    DATA.write_text(json.dumps(db, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    size = sum(p.stat().st_size for p in (ROOT / "assets" / "photos").rglob("*.jpg"))
    print(f"{len(photos)} photos for {mid}; all match photos now {size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
