"""Write data/connections.json: when each player who also turned out for another club was at Coventry.

    python scripts/build_connections.py "<workbook>.xlsx"

The spells come from the workbook's "Coventry Career Spells" sheet. Only the spells are used: the games are
worked out on the page from the line-ups, because the workbook's "Connection Match Detail" sheet points at row
numbers in Opposition Appearances and those have moved. Players the sheet does not have are in EXTRA below.
"""
import json
import sys
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
# Workbook name -> the site's name, for players who share a name with somebody else (data/player-splits.json)
SITE_NAMES = {
    "Danny Ward": "Danny Ward (b. 1990)",
    "Luke Thomas": "Luke Thomas (b. 1999)",
    "Michael Rose": "Michael Rose (b. 1995)",
}
# name: [(from, to, loan)]. Seen for another club, but not in the workbook's sheet. Dates from Wikipedia.
EXTRA = {
    "Jordan Henderson": [("2009-01-29", "2009-04-08", True)],
    "Andy Webster": [("2013-08-10", "2015-05-19", False)],
    "Bassala Sambou": [("2011-01-01", "2016-12-31", False)],
    "Marko Maroši": [("2019-01-01", "2021-12-31", False)],
    "Matthew Pennington": [("2014-01-01", "2015-12-31", True)],
}


def main():
    ws = openpyxl.load_workbook(sys.argv[1], data_only=True, read_only=True)["Coventry Career Spells"]
    players, started = {}, False
    for r in ws.iter_rows(values_only=True):
        if r[0] == "Player":
            started = True
        elif started and r[0]:
            name = SITE_NAMES.get(r[0], r[0])
            players.setdefault(name, []).append((f"{r[5]:%Y-%m-%d}", f"{r[8]:%Y-%m-%d}", r[4] == "Loan"))
    for name, spells in EXTRA.items():
        players.setdefault(name, spells)

    football = json.loads((ROOT / "data/football.json").read_text(encoding="utf-8"))
    known, cov, other = set(), set(), {}
    for m in football["matches"]:
        for side, team in ((m["hp"], m["home"]), (m["ap"], m["away"])):
            for p in side:
                known.add(p["name"])
                if "unused" in p["role"].lower():
                    continue
                if team == "Coventry City":
                    cov.add(p["name"])
                elif not team.startswith("Coventry City"):
                    other.setdefault(p["name"], set()).add(team)
    for name in players:
        if name not in known:
            print(f"WARNING: {name} is not in any line-up on the site; check SITE_NAMES")
    for name in sorted(cov & set(other) - set(players)):
        print(f"WARNING: {name} seen for Coventry and {', '.join(other[name])} but has no spell; add to EXTRA")

    out = {
        "note": "When players were at Coventry: [from, to, loan]. Made by scripts/build_connections.py. "
        "Where only the year is known the dates are 1 Jan and 31 Dec. 9999 = still there.",
        "players": dict(sorted(players.items())),
    }
    text = json.dumps(out, ensure_ascii=False, separators=(",", ":")).replace(']],"', ']],\n"')
    (ROOT / "data/connections.json").write_text(text + "\n", encoding="utf-8")
    print(len(players), "players")


main()
