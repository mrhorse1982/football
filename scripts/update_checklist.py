"""Writes data/programme-checklist.json from an export of the programme and ticket tick list.

    python scripts/update_checklist.py <export.jsonl>

The export has one JSON object per line: {"id": "MATCH-000001", "data": {"programme": true, "ticket": false}, ...}.
Only the match ids whose programme is ticked are kept. The hand-kept lists are carried over from the
current file: "digital" (the club only made a digital programme) and "none" (no official programme was made).
"""
import datetime
import json
import sys
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"


def main(export):
    owned = set()
    rows = 0
    for line in Path(export).read_text(encoding="utf-8").splitlines():
        start = line.find('{"')
        if start < 0:
            continue
        try:
            row = json.loads(line[start:])
        except ValueError:
            continue
        if "id" in row and "data" in row:
            rows += 1
            if row["data"].get("programme"):
                owned.add(row["id"])
    if not rows:
        sys.exit("No games found in the export, so nothing was changed.")
    games = {
        m["id"]
        for m in json.loads((DATA / "football.json").read_text(encoding="utf-8"))["matches"]
        if m["category"] == "Coventry City game"
    }
    if owned - games:
        print("Not Coventry first-team games, left out:", ", ".join(sorted(owned - games)))
    owned &= games
    target = DATA / "programme-checklist.json"
    kept = json.loads(target.read_text(encoding="utf-8")) if target.exists() else {}
    out = {
        "note": "Coventry first-team games whose programme Carl has ticked on the tick list (written by scripts/update_checklist.py). Games in digital (hand-kept) had a digital programme only and games in none (hand-kept) had no official programme; every other Coventry game shows as missing.",
        "updated": datetime.date.today().isoformat(),
        "digital": sorted(kept.get("digital", [])),
        "none": sorted(kept.get("none", [])),
        "owned": sorted(owned),
    }
    target.write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{len(owned)} of {len(games)} programmes ticked")


if __name__ == "__main__":
    main(sys.argv[1])
