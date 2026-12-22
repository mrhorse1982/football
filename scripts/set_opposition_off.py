#!/usr/bin/env python3
"""Set opposition starters' "off" minutes in data/football.json from known substitution pairs.

    python scripts/set_opposition_off.py pairs.json

The workbook does not hold who each opposition substitute replaced, so these minutes live
only in football.json (build_data.py carries them over). pairs.json maps a match id to
{player who went off: minute}. For every match id in the file the old minutes are cleared
first, so an empty {} blanks a game whose substitutions are not known."""
import json
import sys
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data" / "football.json"


def main():
    pairs = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    data = json.loads(DATA.read_text(encoding="utf-8"))
    for m in data["matches"]:
        if m["id"] not in pairs:
            continue
        off = dict(pairs[m["id"]])
        for p in m["hp"] + m["ap"]:
            if p["kind"] == "opp":
                p["off"] = off.pop(p["name"], "")
        if off:
            print(f"WARNING {m['id']}: not in the opposition line-up: {', '.join(off)}")
    DATA.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    main()
