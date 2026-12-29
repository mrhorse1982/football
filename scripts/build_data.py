#!/usr/bin/env python3
"""Rebuild the site's data file from the Football KPI workbook.

Usage (from the repository folder):

    python scripts/build_data.py "path/to/Football KPI.xlsx"

It reads the workbook's saved values (no Excel needed) and writes
data/football.json, which index.html loads. Every page on the site, including
season lists, head-to-heads, player pages, records, ground progress and the
match links, is worked out from that one file. So after adding matches to the
workbook, run this script, commit data/football.json, and the whole site updates.

Sheets used:
  Visit Log                  one row per match (the master list)
  Goal Events / Card Events  Coventry senior goals and cards
  Player Minutes             Coventry senior line-ups and minutes
  Opposition Appearances     opposition line-ups in Coventry senior games
  Youth & Other Players / Goal Events / Cards   youth and other games
  Stadium Tracker            the 92 grounds
  Historic Grounds           demolished grounds
  Away Fixtures              upcoming away games

Hand-kept file used too:
  data/player-splits.json    two different players who share a name: gives each
                             one its own name on the site, chosen by the team he
                             played for in that game (e.g. the two Reece James)

Team names and player names can be changed for the site only (the workbook
keeps its own) in TEAM_RENAMES and PLAYER_RENAMES below.

Requires: pip install openpyxl
"""
import datetime as dt
import json
import re
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path

try:
    import openpyxl
except ImportError:
    sys.exit("This script needs openpyxl. Install it with:  pip install openpyxl")

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "football.json"
SPLITS = ROOT / "data" / "player-splits.json"
COV = "Coventry City"
# Site name for a team whose workbook name should be shown differently.
# The workbook is left as it is; every rebuild applies these.
TEAM_RENAMES = {
    "Coventry City CC": "Coventry City U21",  # Carl, 14 Dec 2026
    "Aston Villa CC": "Aston Villa U21",  # Carl, 14 Dec 2026
    # Goal Events names the team "Espanyol" but the Visit Log says "RCD Espanyol"
    # (MATCH-000373), which hid Fernandez's goal from the scoreboard; Carl, 21 Dec 2026
    "Espanyol": "RCD Espanyol",
}
# Referees written two ways in the workbook's Visit Log
REFEREE_RENAMES = {
    "Andrew Madley": "Andy Madley",
}
# Site spelling for a player whose workbook name is wrong (fixes typos without
# touching the workbook). Applied to line-ups, goals and cards on every rebuild.
PLAYER_RENAMES = {
    "Adam Cain": "Ashley Cain",  # no Adam Cain at Coventry; Carl, 14 Dec 2026
    # one player, two spellings; Carl, 22 Dec 2026
    "Marko Marosi": "Marko Maroši",
    "Ruben Rodrigues": "Rúben Rodrigues",
    "Julien Da Costa": "Julien Dacosta",  # Carl, 28 Dec 2026
    # wrong first names in the August 2009 games (Sky Blue Archive); Carl, 29 Dec 2026
    "Daniel Eastwood": "Freddy Eastwood",
    "Ashley Walker": "Adam Walker",
    "Jordan Blackwell": "Jacob Blackwell",
    "Callum Grogan": "Connor Grogan",
    # goal or card spelt differently from the line-up; Carl, 22 Dec 2026
    "Ismaeil Matar": "Ismail Matar",
    "Dusan Tadic": "Dušan Tadić",
    "Djibril Gueye": "Djibril Guèye",
    "Mads Frökjaer-Jensen": "Mads Frøkjær-Jensen",
    "Ozan Kökcü": "Ozan Kökçü",
    "J. Mukeh": "Joshua Mukeh",
    "Loic Essomba": "Loïc Essomba",
    "Takis Panagiotou": "Panagiotis Panagiotou",
    "A. Hernández": "Aldayr Hernández",
    "Aldayr Hernandez": "Aldayr Hernández",
    "V. Armanavičius": "Vilius Armanavičius",
    "Vilius Armanavicius": "Vilius Armanavičius",
    "J. Januševskij": "Justinas Januševskis",
    "Justinas Janusevskis": "Justinas Januševskis",
    "P. Srebalius": "Pijus Srėbalius",
    "N. Žebrauskas": "Natanas Žebrauskas",
    "Natanas Zebrauskas": "Natanas Žebrauskas",
    "B. Šatkus": "Benas Šatkus",
    "Benas Satkus": "Benas Šatkus",
    # one-word names other players may share, so only for these teams
    ("Gabriel", "Arsenal"): "Gabriel Magalhães",
    ("Falcao", "Atlético de Madrid"): "Radamel Falcao",
    ("Thiago", "FC Barcelona"): "Thiago Alcântara",
    ("Thiago", "FC Bayern München"): "Thiago Alcântara",
    ("Vinicius", "Moreirense"): "Vinícius",
}
# Games that went to extra time: 120 minutes long, so a Coventry substitute's
# entry minute counts back from 120 and a starter off after 90 is still "off".
# Coventry line-up mistakes in the workbook for one game: wrong player, missing substitute, time taken off.
# Everton friendly, 2 Aug 2009: Coventry Telegraph report (ToffeeWeb also has Gilbert on for Hall).
LINEUP_FIXES = {
    "MATCH-000016": {
        "rename": {"Elliott Ward": "Peter Gilbert"},
        "off": {"Clinton Morrison": 85},
        "add": {"Shaun Jeffers": 5},  # used substitute: minutes played
    },
}
EXTRA_TIME = {f"MATCH-000{n}" for n in ("011", "017", "018", "066", "216", "264", "300", "318")}
HEADER_ROW = 5  # data sheets have their column titles on row 5 (Stadium Tracker: row 4)


# ---------------------------------------------------------------- helpers
def to_date(v):
    if isinstance(v, dt.datetime):
        return v.date()
    if isinstance(v, dt.date):
        return v
    if isinstance(v, (int, float)):  # Excel serial number
        return (dt.datetime(1899, 12, 30) + dt.timedelta(days=float(v))).date()
    if isinstance(v, str) and v.strip():
        for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d %b %Y", "%d %B %Y"):
            try:
                return dt.datetime.strptime(v.strip()[:10] if fmt == "%Y-%m-%d" else v.strip(), fmt).date()
            except ValueError:
                pass
    return None


def fmt_date(v):
    d = to_date(v)
    return d.strftime("%d %b %Y") if d else ""


def fmt_time(v):
    if isinstance(v, (dt.time, dt.datetime)):
        return v.strftime("%H:%M")
    if isinstance(v, (int, float)) and 0 <= v < 1:  # Excel time fraction
        mins = round(v * 24 * 60)
        return f"{mins // 60:02d}:{mins % 60:02d}"
    return str(v or "").strip()


def num(v, default=0):
    if v is None or v == "":
        return default
    try:
        f = float(v)
    except (TypeError, ValueError):
        return default
    return int(f) if f == int(f) else f


def entry(v):
    """An entry minute: a number where possible, else text such as '90+2'; blank stays ''."""
    if v is None or v == "":
        return ""
    if isinstance(v, str):
        v = v.strip()
        return int(v) if v.isdigit() else v
    return num(v)


def text(v):
    return "" if v is None else str(v).strip()


def manager(v):
    """A manager's name, or "" where the workbook says it isn't confirmed."""
    s = text(v)
    return "" if s.lower() == "not confirmed" else s


def yes(v):
    return text(v).lower() in ("yes", "y", "true")


def minute(m, added=None):
    """Return a minute as text, e.g. '57' or '90+4'."""
    if m is None or m == "":
        return ""
    s = str(num(m, m)) if not isinstance(m, str) else m.strip()
    a = num(added, 0)
    return f"{s}+{a}" if a and "+" not in s else s


def sheet_rows(wb, name, key="Match ID", header_row=HEADER_ROW):
    """Rows of a sheet as dicts keyed by the row-5 column titles.

    Stops reading columns at the first blank title, so side tables that some
    sheets keep further to the right are ignored. Rows without `key` are skipped.
    """
    ws = wb[name]
    it = ws.iter_rows(values_only=True)
    for _ in range(header_row - 1):
        next(it)
    header = []
    for h in next(it):
        if h is None:
            break
        header.append(str(h).strip())
    out = []
    for r in it:
        row = dict(zip(header, r[: len(header)]))
        if key and not text(row.get(key)):
            continue
        out.append(row)
    return out


CARD_ICON = {"yellow": "🟨", "straight red": "🟥", "red": "🟥", "second yellow": "🟨🟥"}


# ---------------------------------------------------------------- matches
def build_matches(wb, previous):
    goals, cards, lineups = defaultdict(list), defaultdict(list), defaultdict(lambda: {"home": [], "away": []})

    for name in ("Goal Events", "Youth & Other Goal Events"):
        for r in sheet_rows(wb, name):
            goals[text(r["Match ID"])].append({
                "team": text(r["Scoring Team"]), "player": text(r["Scorer"]),
                "min": minute(r.get("Minute"), r.get("Added Time")), "icon": "⚽",
                "pen": yes(r.get("Penalty?")), "og": yes(r.get("Own Goal?")),
            })
    for name in ("Card Events", "Youth & Other Cards"):
        for r in sheet_rows(wb, name):
            staff = re.search(r"\b(manager|coach)\b", text(r.get("Verification")), re.I)
            cards[text(r["Match ID"])].append({
                "team": text(r["Team"]), "player": text(r["Player"]),
                "min": minute(r.get("Minute")),
                "icon": CARD_ICON.get(text(r.get("Card Type")).lower(), "🟨"),
                "pen": False, "og": False,
                # the Verification note says when the card went to a manager or coach
                **({"staff": staff[1].lower()} if staff else {}),
            })

    # Opposition starters' substitution minutes are not held in the workbook;
    # keep any already in the site data so they are not lost on a rebuild.
    prev_off = {}
    for m in previous.get("matches", []):
        for p in m.get("hp", []) + m.get("ap", []):
            if p.get("kind") == "opp" and p.get("off") not in ("", None):
                prev_off[(m["id"], p["name"])] = p["off"]

    visit = sheet_rows(wb, "Visit Log")
    ha = {text(r["Match ID"]): r for r in visit}

    for r in sheet_rows(wb, "Player Minutes"):
        mid = text(r["Match ID"])
        side = "home" if text(r.get("H/A")).upper().startswith("H") else "away"
        role = text(r["Role"])
        mins = num(r.get("Minutes"))
        lineups[mid][side].append({
            "name": text(r["Player"]), "role": role, "on": "",
            "off": mins if role == "Starter" and 0 < mins < (120 if mid in EXTRA_TIME else 90) else "",
            "minutes": mins, "formation": text(r.get("Formation")), "kind": "cov",
            "comp": text(r.get("Competition")),
        })
    for r in sheet_rows(wb, "Opposition Appearances"):
        mid = text(r["Match ID"])
        v = ha.get(mid)
        side = "away" if v is not None and text(v["Home Team"]) == COV else "home"
        on = r.get("On Minute")
        lineups[mid][side].append({
            "name": text(r["Player"]), "role": text(r["Role"]),
            "on": entry(on),
            "off": prev_off.get((mid, text(r["Player"])), ""),
            "minutes": 90 if text(r["Role"]) == "Starter" else 0, "formation": "", "kind": "opp",
        })
    for r in sheet_rows(wb, "Youth & Other Players"):
        mid = text(r["Match ID"])
        side = "home" if text(r.get("Side")).lower().startswith("h") else "away"
        on = r.get("On minute")
        lineups[mid][side].append({
            "name": text(r["Player"]), "role": text(r["Role"]),
            "on": entry(on),
            "off": prev_off.get((mid, text(r["Player"])), ""),
            "minutes": 90 if text(r["Role"]) == "Starter" else 0, "formation": "", "kind": "opp",
        })

    # Managers: Coventry's and the opposition's are on separate sheets, youth and other games hold both
    managers = defaultdict(dict)
    cov_side = {mid: ("home" if text(v["Home Team"]) == COV else "away") for mid, v in ha.items()}
    for r in sheet_rows(wb, "Selection History"):
        mid = text(r["Match ID"])
        managers[mid][cov_side.get(mid)] = manager(r.get("Coventry Manager"))
    for r in sheet_rows(wb, "Opposition Selections"):
        mid = text(r["Match ID"])
        managers[mid]["away" if cov_side.get(mid) == "home" else "home"] = manager(r.get("Opposition Manager"))
    for r in sheet_rows(wb, "Youth & Other Selections"):
        mid = text(r["Match ID"])
        managers[mid].update(home=manager(r.get("Home Manager")), away=manager(r.get("Away Manager")))

    matches = []
    for r in visit:
        mid = text(r["Match ID"])
        cov = yes(r.get("Coventry Game?"))
        res = text(r.get("Coventry Result"))
        matches.append({
            "id": mid,
            "date": fmt_date(r["Visit Date"]),
            "iso": (to_date(r["Visit Date"]) or dt.date.min).isoformat(),
            "season": text(r.get("Season")),
            "category": text(r.get("Game Category")) or ("Coventry City game" if cov else "Other"),
            "home": text(r["Home Team"]), "away": text(r["Away Team"]),
            "hs": num(r.get("Home Score")), "as": num(r.get("Away Score")),
            "competition": text(r.get("Competition")), "round": text(r.get("Round")),
            "stadium": text(r.get("Stadium")), "location": text(r.get("Stadium Location")),
            "attendance": num(r.get("Attendance")),
            "miles": round(num(r.get("Est. Round Trip Miles"))),
            "opponent": text(r.get("Opponent")),
            "cg": num(r.get("Coventry Goals")) if cov else 0,
            "og": num(r.get("Opponent Goals")) if cov else 0,
            "wdl": res[:1].upper() if cov and res else "",
            "cov": cov,
            "referee": REFEREE_RENAMES.get(text(r.get("Referee")), text(r.get("Referee"))),
            "hm": managers[mid].get("home", ""), "am": managers[mid].get("away", ""),
            "kickoff": fmt_time(r.get("Kick-off Time")),
            "hc": text(r.get("Home Country")), "ac": text(r.get("Away Country")),
            "shootout": text(r.get("Shootout result")),
            "events": goals.get(mid, []) + cards.get(mid, []),
            "hp": keeper_first(lineups[mid]["home"]), "ap": keeper_first(lineups[mid]["away"]),
        })
    matches.sort(key=lambda m: (m["iso"], m["id"]), reverse=True)
    rename_teams(matches)
    for m in matches:
        for side, team in (("hp", m["home"]), ("ap", m["away"])):
            for p in m[side]:
                new = rename_player(p["name"], team)
                if new != p["name"]:
                    p["name"] = new
                    if p["kind"] == "opp" and p["off"] in ("", None):
                        p["off"] = prev_off.get((m["id"], new), "")
        for e in m["events"]:
            e["player"] = rename_player(e["player"], e["team"])
            if e["team"] not in (m["home"], m["away"]):
                print(f"WARNING {m['id']}: event team {e['team']!r} is neither "
                      f"{m['home']!r} nor {m['away']!r}; it won't show on the "
                      "scoreboard. Add it to TEAM_RENAMES.")
    split_players(matches, prev_off)
    fix_lineups(matches)
    for m in matches:
        if m["id"] in EXTRA_TIME:
            m["aet"] = True
        owner = NEUTRAL_MATCHES.get(m["id"]) or NEUTRAL_GROUNDS.get(m["stadium"])
        if owner:
            m["groundClub"] = owner
            if m["id"] in NEUTRAL_MATCHES or m["home"] != owner:
                m["neutral"] = True
        if m["id"] in HOME_ELSEWHERE:
            m["groundClub"] = HOME_ELSEWHERE[m["id"]]
    return matches


def fix_lineups(matches):
    """Apply LINEUP_FIXES to Coventry's players, in place."""
    for m in matches:
        fix = LINEUP_FIXES.get(m["id"])
        if not fix:
            continue
        side = m["hp"] if any(p["kind"] == "cov" for p in m["hp"]) else m["ap"]
        for p in side:
            p["name"] = fix["rename"].get(p["name"], p["name"])
            if p["name"] in fix["off"]:
                p["off"] = p["minutes"] = fix["off"][p["name"]]
        names = {p["name"] for p in side}
        for name, mins in fix["add"].items():
            if name not in names:
                side.append({**side[0], "name": name, "role": "Used substitute", "on": "", "off": "", "minutes": mins})


def rename_player(name, team):
    """Site spelling of a player's name; a (name, team) entry applies to that team only."""
    return PLAYER_RENAMES.get((name, team)) or PLAYER_RENAMES.get(name, name)


def rename_teams(obj):
    """Apply TEAM_RENAMES to every team name (exact matches only), in place."""
    if isinstance(obj, dict):
        for k, v in obj.items():
            if isinstance(v, str):
                obj[k] = TEAM_RENAMES.get(v, v)
            else:
                rename_teams(v)
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            if isinstance(v, str):
                obj[i] = TEAM_RENAMES.get(v, v)
            else:
                rename_teams(v)
    return obj


def split_players(matches, prev_off):
    """Give same-named different players their own names (data/player-splits.json).

    Each rule names the workbook spelling, the teams that player appeared for, and
    the name to show on the site. A name used by a rule but seen for a team no rule
    lists is reported, so a new club can be added to the right player."""
    rules = json.loads(SPLITS.read_text(encoding="utf-8")).get("players", []) if SPLITS.exists() else []
    by = {(r["name"], t): r["as"] for r in rules for t in r["teams"]}
    names = {r["name"] for r in rules}
    unknown = set()

    def rename(mid, name, team):
        if name not in names:
            return name
        new = by.get((name, team))
        if not new:
            unknown.add(f"{name} ({team}, {mid})")
            return name
        return new

    for m in matches:
        for side, team in (("hp", m["home"]), ("ap", m["away"])):
            for p in m[side]:
                new = rename(m["id"], p["name"], team)
                if new != p["name"]:
                    p["name"] = new
                    if p.get("kind") == "opp" and p.get("off") in ("", None):
                        p["off"] = prev_off.get((m["id"], new), "")
        for e in m["events"]:
            e["player"] = rename(m["id"], e["player"], e["team"])
    for u in sorted(unknown):
        print(f"WARNING: {u} matches no rule in data/player-splits.json; add the team to the right player")


def keeper_first(lineup):
    """Move the team's goalkeeper to the top of the starting XI.

    The workbook has no positions, so keepers are named in data/goalkeepers.json
    (hand-kept). If no starter is a listed keeper, the order is left as it is.
    """
    f = ROOT / "data" / "goalkeepers.json"
    keepers = set(json.loads(f.read_text(encoding="utf-8")).get("goalkeepers", [])) if f.exists() else set()
    gk = next((p for p in lineup if p["role"] == "Starter" and p["name"] in keepers), None)
    return [gk] + [p for p in lineup if p is not gk] if gk else lineup


# ---------------------------------------------------------------- grounds
def build_grounds(wb):
    grounds = []
    for r in sheet_rows(wb, "Stadium Tracker", key="Club", header_row=4):
        if text(r.get("League")) not in ("Premier League", "Championship", "League One", "League Two"):
            continue
        grounds.append({
            "club": text(r["Club"]), "league": text(r["League"]), "stadium": text(r.get("Stadium")),
            "city": text(r.get("City")), "capacity": num(r.get("Capacity")),
            "visited": yes(r.get("Visited?")), "first": fmt_date(r.get("First Visit")),
            "visits": num(r.get("Times Visited")),
        })
    return grounds


def build_historic(wb):
    """Historic Grounds lays each ground out as a 4-row card in a 4-column block."""
    ws = wb["Historic Grounds"]
    grid = [list(r) for r in ws.iter_rows(min_row=HEADER_ROW, values_only=True)]
    out = []
    for top in range(0, len(grid), 1):
        for col, v in enumerate(grid[top]):
            s = text(v)
            if s and "(" in s and col % 4 == 0 and (top == 0 or not text(grid[top - 1][col])):
                cell = lambda k: text(grid[top + k][col]) if top + k < len(grid) and col < len(grid[top + k]) else ""
                out.append({"ground": s, "status": cell(1), "visits": cell(2), "dates": cell(3)})
    return out


def build_upcoming(wb, grounds):
    known = {g["stadium"]: g["visited"] for g in grounds}
    out = []
    for r in sheet_rows(wb, "Away Fixtures", key="Opponent"):
        ground = text(r.get("Stadium"))
        out.append({
            "date": fmt_date(r.get("Date")), "opp": text(r["Opponent"]), "ground": ground,
            "visited": yes(r.get("Visited?")) if r.get("Visited?") is not None else known.get(ground, False),
        })
    return out


# ---------------------------------------------------------------- derived
def build_teams(matches, grounds):
    teams = []
    for g in grounds:
        t = g["club"]
        h = [m for m in matches if m["cov"] and m["opponent"] == t]
        teams.append({
            "team": t, "league": g["league"],
            "apps": sum(1 for m in matches if t in (m["home"], m["away"])),
            "h2h": len(h),
            "w": sum(m["wdl"] == "W" for m in h), "d": sum(m["wdl"] == "D" for m in h),
            "l": sum(m["wdl"] == "L" for m in h),
            "gf": sum(m["cg"] for m in h), "ga": sum(m["og"] for m in h),
        })
    teams.sort(key=lambda t: -t["apps"])
    return teams


# Neutral venues (cup semi-finals and finals). A game here counts towards
# head-to-head records but not towards the Home & Away tracker, even though one
# side is listed as the home team. Ground -> the team whose home it is: that
# team's own games there are home games unless listed in NEUTRAL_MATCHES.
NEUTRAL_GROUNDS = {"Wembley Stadium": "England"}
# Single games played at a neutral ground that is someone else's home (match id ->
# the club whose ground it is), e.g. county cup finals. Carl confirmed each one.
NEUTRAL_MATCHES = {
    "MATCH-000146": "England",  # England v Scotland, Euro 2020 finals: a tournament game, not an England home game
    "MATCH-000394": "Wellingborough Town",  # Welford Vics Res v Weldon Utd 'A', 2006 cup final
}
# Coventry home games played at another club's ground (match id -> the club whose
# ground it is). These count as home games everywhere. Carl confirmed each one.
HOME_ELSEWHERE = {
    "MATCH-000181": "Burton Albion",  # Coventry v Bristol City, League Cup 2022: moved to the Pirelli Stadium
}


def build_clubrows(matches, grounds):
    """Home & Away tracker: seen each club at home (h), away (a), and visited its ground (g)."""
    played = [m for m in matches if m["cov"] and not m.get("neutral")]
    out = []
    for g in grounds:
        c = g["club"]
        out.append({
            "club": c, "league": g["league"],
            "h": any(m["home"] == COV and m["away"] == c for m in played),
            "a": any(m["away"] == COV and m["home"] == c for m in played),
            "g": g["visited"],
        })
    return out


def build_players(matches):
    P = defaultdict(lambda: {"cov": [], "opp": [], "goals": []})
    for m in matches:
        for side, team, other in (("hp", m["home"], m["away"]), ("ap", m["away"], m["home"])):
            for p in m[side]:
                if not p["name"]:
                    continue
                if p["kind"] == "cov":
                    P[p["name"]]["cov"].append({
                        "id": m["id"], "date": m["date"], "season": m["season"], "opp": m["opponent"],
                        "comp": p.get("comp") or m["competition"], "role": p["role"], "min": p["minutes"],
                    })
                else:
                    P[p["name"]]["opp"].append({
                        "id": m["id"], "date": m["date"], "team": team, "opp": other,
                        "role": p["role"], "on": p["on"],
                    })
        for e in m["events"]:
            if e["icon"] == "⚽" and not e["og"] and e["player"]:
                other = m["away"] if e["team"] == m["home"] else m["home"]
                P[e["player"]]["goals"].append({
                    "id": m["id"], "date": m["date"], "team": e["team"], "opp": other, "min": e["min"],
                })
    return [{"name": n, **P[n]} for n in sorted(P)]


# ---------------------------------------------------------------- in memoriam
def plain(name):
    """Compare names without the † marker, accents or case."""
    n = unicodedata.normalize("NFKD", str(name).replace("†", "")).encode("ascii", "ignore").decode()
    return " ".join(n.lower().split())


def build_memorial(wb, matches, players):
    """People Carl has seen who have died: the workbook's Player Memorials register,
    plus birth dates and second sources from data/memorial-extra.json, plus the
    games he saw them in (as a player, manager or referee)."""
    extra_file = ROOT / "data" / "memorial-extra.json"
    extra = json.loads(extra_file.read_text(encoding="utf-8")) if extra_file.exists() else {}
    extra = {plain(k): v for k, v in extra.items() if not k.startswith("_")}

    ws = wb["Player Memorials"]
    people, urls = [], {}
    for r in ws.iter_rows(min_row=5, values_only=True):
        a = text(r[0]) if r else ""
        if not a:
            continue
        if isinstance(r[1], (dt.datetime, dt.date)):
            people.append({"name": a, "died": to_date(r[1]), "about": text(r[2]), "source": text(r[3])})
        elif text(r[1]).startswith("http"):
            urls[a] = text(r[1])

    by_id = {m["id"]: m for m in matches}
    seen = defaultdict(dict)  # plain name -> {match id: role}
    for p in players:
        k = plain(p["name"])
        for a in p["cov"]:
            seen[k][a["id"]] = ("Coventry City", a["role"])
        for a in p["opp"]:
            seen[k][a["id"]] = (a["team"], a["role"])
    for m in matches:
        if m["referee"]:
            seen[plain(m["referee"])][m["id"]] = ("Referee", "Referee")
    for r in sheet_rows(wb, "Opposition Selections"):
        if text(r.get("Opposition Manager")):
            seen[plain(r["Opposition Manager"])][text(r["Match ID"])] = (text(r.get("Opponent")), "Manager")
    for r in sheet_rows(wb, "Youth & Other Selections"):
        for side in ("Home", "Away"):
            if text(r.get(f"{side} Manager")):
                seen[plain(r[f"{side} Manager"])][text(r["Match ID"])] = (text(r.get(f"{side} team")), "Manager")

    out = []
    for p in people:
        k = plain(p["name"])
        x = extra.get(k, {})
        games = sorted((i for i in seen.get(k, {}) if i in by_id), key=lambda i: (by_id[i]["iso"], i))
        if x.get("died"):  # a confirmed correction to the workbook's date
            p["died"] = to_date(x["died"])
        born = to_date(x.get("born"))
        age = None
        if born and p["died"]:
            age = p["died"].year - born.year - ((p["died"].month, p["died"].day) < (born.month, born.day))
        last = games[-1] if games else None
        team, role = seen[k][last] if last else ("", "")
        sources = [[p["source"], urls.get(p["name"]) or urls.get(p["source"], "")]]
        if x.get("source2"):
            sources.append(x["source2"])
        notes = [x["note"]] if x.get("note") else []
        if not games:
            notes.append("Not found in the match data.")
        out.append({
            "name": p["name"], "about": p["about"],
            "died": fmt_date(p["died"]), "diedIso": p["died"].isoformat() if p["died"] else "",
            "born": fmt_date(born), "age": age, "ageApprox": bool(x.get("born_approx")),
            "games": len(games), "first": games[0] if games else "", "last": last or "",
            "team": team, "role": role, "sources": sources, "notes": notes,
        })
    out.sort(key=lambda x: x["diedIso"], reverse=True)
    return out


# ---------------------------------------------------------------- main
def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    src = Path(sys.argv[1])
    previous = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    wb = openpyxl.load_workbook(src, read_only=True, data_only=True)

    matches = build_matches(wb, previous)
    grounds = build_grounds(wb)
    data = {
        "built": dt.datetime.now().strftime("%d %b %Y %H:%M"),
        "source": src.name,
        "matches": matches,
        "teams": build_teams(matches, grounds),
        "grounds": grounds,
        "clubrows": build_clubrows(matches, grounds),
        "memorial": None,
        "historic": build_historic(wb),
        "upcoming": build_upcoming(wb, grounds),
    }
    # Used for the In Memoriam list and the count below. Not written to the file: js/app.js works the
    # same list out from the line-ups (buildPlayers), which halves the download.
    players = build_players(matches)
    data["memorial"] = build_memorial(wb, matches, players)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    senior = [m for m in matches if m["category"] == "Coventry City game"]
    print(f"Wrote {OUT.relative_to(ROOT)}: {len(matches)} matches ({len(senior)} Coventry senior), "
          f"{len(players)} players, latest {matches[0]['date']} {matches[0]['home']} v {matches[0]['away']}")


if __name__ == "__main__":
    main()
