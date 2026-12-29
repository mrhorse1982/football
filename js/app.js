// My Football History — site code.
// All figures come from data/football.json, which scripts/build_data.py
// builds from the Football KPI workbook. Nothing below is hard-coded data:
// re-run the script after updating the workbook and every page follows.
let DB;
// EA escapes text for an HTML attribute (keeps the exact name, used as a key). E is for text people read:
// it also hides the "(b. 1993)" tag that data/player-splits.json adds to tell same-named players apart.
const EA = (x) => String(x ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]),
  E = (x) => EA(String(x ?? "").replace(/ \(b\. \d{4}\)/g, "")),
  $ = (x) => document.getElementById(x);
// Country flags for Other Games. FIFA-style codes in the workbook map to the
// SVG files in assets/flags (from the MIT-licensed flag-icons set, plus a
// Northern Cyprus flag drawn for this site). Add a code here if a new
// country appears; unknown codes show the code as a small text badge.
const FLAGS = {
  ENG: ["gb-eng", "England"],
  SCO: ["gb-sct", "Scotland"],
  WAL: ["gb-wls", "Wales"],
  NIR: ["gb-nir", "Northern Ireland"],
  IRL: ["ie", "Republic of Ireland"],
  GRE: ["gr", "Greece"],
  EST: ["ee", "Estonia"],
  FIN: ["fi", "Finland"],
  ITA: ["it", "Italy"],
  NED: ["nl", "Netherlands"],
  TUR: ["tr", "Turkey"],
  GER: ["de", "Germany"],
  NCY: ["ncy", "Northern Cyprus"],
  CYP: ["cy", "Cyprus"],
  LTU: ["lt", "Lithuania"],
  LUX: ["lu", "Luxembourg"],
  MLT: ["mt", "Malta"],
  ARM: ["am", "Armenia"],
  BEL: ["be", "Belgium"],
  SVN: ["si", "Slovenia"],
  ROU: ["ro", "Romania"],
  LVA: ["lv", "Latvia"],
  FRA: ["fr", "France"],
  MON: ["mc", "Monaco"],
  MCO: ["mc", "Monaco"],
  CRO: ["hr", "Croatia"],
  DEN: ["dk", "Denmark"],
  POR: ["pt", "Portugal"],
  ESP: ["es", "Spain"],
  JPN: ["jp", "Japan"],
  HON: ["hn", "Honduras"],
  SEN: ["sn", "Senegal"],
  UAE: ["ae", "United Arab Emirates"],
  KOR: ["kr", "South Korea"],
  SUI: ["ch", "Switzerland"],
  MEX: ["mx", "Mexico"],
  GAB: ["ga", "Gabon"],
};
// ---- Club badges: real badge from data/crests.json when available, otherwise a placeholder shield.
// Add ?crests=off to the address to see placeholder shields only.
let CRESTS = {};
// data/shootouts.json: penalty shootouts kick by kick (hand-kept, optional)
let SHOOTOUTS = {};
// data/subs.json: who each substitute replaced, match id → [[player on, player off, minute]] (optional)
let SUBS = {};
// data/grounds-photos.json: one free-licence stadium photo per ground (Wikimedia Commons), with credit (hand-kept, optional)
let GPHOTOS = {};
// data/photos.json: Carl's own photos from each match (made by scripts/add_photos.py, optional)
let MPHOTOS = {};
// "videos" in data/photos.json: match id -> list of {src, poster, caption}, added by hand, files in assets/videos/
let MVIDEOS = {};
// data/tickets.json: photos of Carl's own match tickets, private details painted over (hand-kept, optional).
// A game with more than one ticket has a list of them. A ticket for two games names the other in "also".
let TICKETS = {};
// data/programmes.json: covers of Carl's own match programmes (hand-kept, optional).
// A programme for two games names the other in "also".
let PROGRAMMES = {};
// data/season-tickets.json: Carl's own season tickets, oldest first (hand-kept, optional). Each card has the
// season or seasons it was used for, an optional name, and its pictures (front and back).
let SEASONTIX = [];
// data/programme-checklist.json: the programmes ticked on Carl's tick list (written by scripts/update_checklist.py),
// and two hand-kept lists: "digital" (digital programme only) and "none" (no official programme made)
let CHECKLIST = { owned: [] };
const COLLECTION = {
  tickets: { title: "My tickets", one: "Ticket", icon: "🎟️", pics: () => TICKETS },
  programmes: { title: "My programmes", one: "Programme", icon: "📖", pics: () => PROGRAMMES },
  checklist: { title: "Programme checklist", icon: "✅" },
  seasons: { title: "My season tickets", one: "Season ticket", icon: "🎫", pics: () => SEASONTIX },
  photos: { title: "My match photos", one: "Photo", icon: "📷", pics: () => MPHOTOS },
  photocheck: { title: "Photo checklist", icon: "☑️" },
};
// Match page section with my ticket, my programme or both side by side; each opens in the lightbox
function keepsakes(m) {
  let t = [TICKETS[m.id] || []].flat(),
    p = [PROGRAMMES[m.id] || []].flat(),
    list = [...t, ...p],
    tkt = t.length > 1 ? "tickets" : "ticket",
    group = "keep:" + m.id;
  if (!list.length) return "";
  return `<h3 class="sec">${t.length ? "🎟️" : "📖"} My ${t.length && p.length ? tkt + " and programme" : t.length ? tkt : "programme"}</h3>${keepRow(list, group)}`;
}
// Row of pictures that open in the lightbox; upright ones (programmes, some tickets) are narrower
function keepRow(list, group, cls = "keep") {
  LB.groups[group] = list;
  return `<div class="${cls}">${list
    .map(
      (x, i) =>
        `<button class="${/^assets\/tickets\//.test(x.src) ? (+x.h > +x.w ? "tkt tall" : "tkt") : +x.h > +x.w ? "prog" : "tkt"}" data-lb="${EA(group)}" data-i="${i}" title="${EA(x.caption)}: click to enlarge"><img src="${EA(x.src)}" width="${+x.w}" height="${+x.h}" alt="${EA(x.caption)}" loading="lazy"></button>`,
    )
    .join("")}</div>`;
}
let GEO = {};
// data/league-finishes.json: where Coventry finished in the league each season (hand-kept, optional)
let FINISHES = {};
// data/promotion-season.json: the words and photos for the Promotion Season page
let STORY = null;
// Small camera tag for match lists: shows how many of my photos a game has
function pcam(m) {
  let n = (MPHOTOS[m.id] || []).length;
  return n ? ` <span class="pcam" title="${n} of my photos">📷 ${n}</span>` : "";
}
// Photo grid; each thumbnail opens the full-size viewer (lightbox) for its group
// (limit: show that many, with a button to show the rest; used on ground pages, which can gather hundreds)
function photoGrid(list, group, limit = Infinity) {
  return `<div class="ph-grid${list.length > limit ? " ph-cut" : ""}">${list
    .map(
      (p, i) =>
        `<button class="ph-th" data-lb="${EA(group)}" data-i="${i}" title="${EA(p.label || p.caption || "Open photo")}"><img src="${EA(p.thumb || p.src)}" alt="${EA(p.caption || "My photo")}" loading="lazy">${p.label ? `<span>${E(p.label)}</span>` : ""}</button>`,
    )
    .join("")}</div>${list.length > limit ? `<button class="btn ph-more" onclick="this.previousElementSibling.classList.remove('ph-cut');this.remove()">Show all ${list.length} photos</button>` : ""}`;
}
let LB = { groups: {}, list: [], i: 0 };
function lbShow(i) {
  let n = LB.list.length,
    p = LB.list[(LB.i = (i + n) % n)],
    box = document.getElementById("lb");
  box.querySelector("img").src = p.src;
  box.querySelector(".lb-cap").innerHTML =
    `${p.caption ? E(p.caption) + " · " : ""}${p.label ? E(p.label) + " · " : ""}${LB.i + 1} of ${n}${p.match ? ` · <a href="#${EA(p.match)}">Open match</a>` : ""}`;
}
function lbOpen(group, i) {
  LB.list = LB.groups[group] || [];
  if (!LB.list.length) return;
  let box = document.getElementById("lb");
  if (!box) {
    box = document.createElement("div");
    box.id = "lb";
    box.innerHTML =
      '<button class="lb-x" aria-label="Close">✕</button><button class="lb-p" aria-label="Previous">‹</button><figure><img alt="My photo"><figcaption class="lb-cap"></figcaption></figure><button class="lb-n" aria-label="Next">›</button>';
    document.body.appendChild(box);
    box.addEventListener("click", (e) => {
      if (e.target.closest(".lb-p")) lbShow(LB.i - 1);
      else if (e.target.closest(".lb-n")) lbShow(LB.i + 1);
      else if (e.target.closest(".lb-x") || e.target === box || e.target.closest("a")) lbClose();
    });
  }
  box.classList.add("on");
  document.body.classList.add("lb-open");
  lbShow(i);
}
function lbClose() {
  document.getElementById("lb")?.classList.remove("on");
  document.body.classList.remove("lb-open");
}
document.addEventListener("click", (e) => {
  let b = e.target.closest("[data-lb]");
  if (b) lbOpen(b.dataset.lb, +b.dataset.i);
});
document.addEventListener("keydown", (e) => {
  if (!document.getElementById("lb")?.classList.contains("on")) return;
  if (e.key === "Escape") lbClose();
  else if (e.key === "ArrowLeft") lbShow(LB.i - 1);
  else if (e.key === "ArrowRight") lbShow(LB.i + 1);
});
window.addEventListener("hashchange", lbClose);
const CRESTS_ON = !/[?&]crests=off/.test(location.search);
const CLUB_COLOURS = {
  "Coventry City": ["#6cabdd", "#fff"],
  "Hull City": ["#f5a12d", "#111"],
  "Bristol City": ["#e21a23", "#fff"],
  Millwall: ["#001e50", "#fff"],
  Middlesbrough: ["#e11b22", "#fff"],
  "Preston North End": ["#1b2f5b", "#fff"],
  "Sheffield United": ["#ee2737", "#fff"],
  "Birmingham City": ["#0000a0", "#fff"],
  "Derby County": ["#111", "#fff"],
  "Stoke City": ["#e03a3e", "#fff"],
  "Blackburn Rovers": ["#009ee0", "#fff"],
  "Cardiff City": ["#0070b5", "#fff"],
  Portsmouth: ["#001489", "#fff"],
  "Swansea City": ["#fff", "#111"],
  Watford: ["#fbee23", "#111"],
  "West Bromwich Albion": ["#122f67", "#fff"],
  "Sheffield Wednesday": ["#3e65b0", "#fff"],
  "Ipswich Town": ["#3a64a3", "#fff"],
  Sunderland: ["#eb172b", "#fff"],
  "Norwich City": ["#fff200", "#00a650"],
  "Queens Park Rangers": ["#1d5ba4", "#fff"],
  Southampton: ["#d71920", "#fff"],
  "Nottingham Forest": ["#dd0000", "#fff"],
  "Leicester City": ["#003090", "#fdbe11"],
  "Luton Town": ["#f78f1e", "#002d62"],
  "Oxford United": ["#ffd500", "#001e3d"],
  "Leeds United": ["#fff", "#1d428a"],
  Blackpool: ["#f68712", "#fff"],
  "Huddersfield Town": ["#0e63ad", "#fff"],
  "Milton Keynes Dons": ["#fff", "#111"],
  Everton: ["#003399", "#fff"],
  Liverpool: ["#c8102e", "#fff"],
  Burnley: ["#6c1d45", "#99d6ea"],
  "Wolverhampton Wanderers": ["#fdb913", "#111"],
  Barnsley: ["#d71920", "#fff"],
  "Doncaster Rovers": ["#e0001b", "#fff"],
  "Peterborough United": ["#0057b8", "#fff"],
  "Plymouth Argyle": ["#00523f", "#fff"],
  "Shrewsbury Town": ["#0a3d91", "#f2a900"],
  "Crystal Palace": ["#1b458f", "#c4122e"],
  Fulham: ["#111", "#fff"],
  "Tottenham Hotspur": ["#132257", "#fff"],
  "Notts County": ["#111", "#fff"],
  Reading: ["#004494", "#fff"],
  "Crewe Alexandra": ["#e30613", "#fff"],
  "Northampton Town": ["#7a263a", "#fff"],
  "Rotherham United": ["#d71921", "#fff"],
  "Swindon Town": ["#d71920", "#fff"],
  "AFC Bournemouth": ["#da291c", "#111"],
  Arsenal: ["#ef0107", "#fff"],
  "Brighton & Hove Albion": ["#0057b8", "#fff"],
  "Manchester United": ["#da291c", "#fbe122"],
  "Newcastle United": ["#241f20", "#fff"],
  "Charlton Athletic": ["#d4021d", "#fff"],
  Wrexham: ["#d71920", "#fff"],
  "Burton Albion": ["#fde100", "#111"],
  Stevenage: ["#e2001a", "#fff"],
  "Colchester United": ["#0050a0", "#fff"],
  "Crawley Town": ["#d71920", "#fff"],
  "Port Vale": ["#fff", "#111"],
  Walsall: ["#e0001b", "#fff"],
  "Aston Villa": ["#670e36", "#95bfe5"],
  Brentford: ["#e30613", "#fff"],
  Chelsea: ["#034694", "#fff"],
  "Manchester City": ["#6cabdd", "#1c2c5b"],
  "Bolton Wanderers": ["#fff", "#263c7e"],
  "AFC Wimbledon": ["#00308f", "#fdda24"],
  "Bradford City": ["#7a1e3d", "#fdb913"],
  "Leyton Orient": ["#d71920", "#fff"],
  "Wigan Athletic": ["#1d59af", "#fff"],
  "Bristol Rovers": ["#1e3f95", "#fff"],
  Chesterfield: ["#1d59af", "#fff"],
  "Exeter City": ["#d71920", "#fff"],
  "Fleetwood Town": ["#e30613", "#fff"],
  Gillingham: ["#1f3e8c", "#fff"],
  "Oldham Athletic": ["#004c97", "#fff"],
  "Salford City": ["#e30613", "#fff"],
  "Tranmere Rovers": ["#fff", "#004c97"],
  "Lincoln City": ["#e0001b", "#fff"],
  "West Ham United": ["#7a263a", "#1bb1e7"],
  Bromley: ["#111", "#fff"],
  "Cambridge United": ["#f6a800", "#111"],
  "Mansfield Town": ["#ffc20e", "#003d7c"],
  "Stockport County": ["#0a3d91", "#fff"],
  "Wycombe Wanderers": ["#0a1f5c", "#7fb2e5"],
  "Accrington Stanley": ["#e30613", "#fff"],
  Barnet: ["#f6a800", "#111"],
  "Cheltenham Town": ["#d71920", "#fff"],
  "Grimsby Town": ["#111", "#fff"],
  "Newport County": ["#f6a800", "#111"],
  Rochdale: ["#1d59af", "#fff"],
  "York City": ["#d71920", "#fff"],
};
function crestBase(team) {
  return String(team)
    .replace(/\s+(U\d\d|CC|II|Reserves)$/i, "")
    .replace(/^Jong\s+/, "");
}
function shieldSvg(team) {
  let base = crestBase(team),
    ini =
      base
        .replace(/\b(FC|AFC|CF|SC|FK|NK|JK|CS|SL|RCD|SV|KSK|TSG|POT|IF)\b|\d+\.?/g, "")
        .replace(/&/g, " ")
        .trim()
        .split(/\s+/)
        .filter((w) => w && !/^(of|de|the)$/i.test(w))
        .map((w) => w[0])
        .join("")
        .slice(0, 3)
        .toUpperCase() || base.slice(0, 2).toUpperCase(),
    h = [...base].reduce((x, c) => (x * 31 + c.charCodeAt(0)) % 360, 11),
    [bg, fg] = CLUB_COLOURS[base] || [`hsl(${h},45%,38%)`, "#fff"],
    edge = bg === "#fff" ? fg : fg === "#fff" ? "rgba(255,255,255,.55)" : fg;
  return `<svg viewBox="0 0 40 46" aria-hidden="true"><path d="M20 2 37 7v14c0 11-7 19-17 23C10 40 3 32 3 21V7z" fill="${bg}" stroke="${edge}" stroke-width="2.4"/><path d="M20 2 37 7v4H3V7z" fill="${fg}" opacity=".28"/><text x="20" y="${ini.length > 2 ? 28 : 29}" text-anchor="middle" font-family="Arial" font-weight="bold" font-size="${ini.length > 2 ? 11 : 13}" fill="${fg}">${E(ini)}</text></svg>`;
}
// Play-off games keep their league as the competition, so name the play-off round as well
// ("Championship Play-Off Final", "League Two Play-Off Semi-Final, 1st leg").
// Cup finals and semi-finals say so too ("EFL Trophy Final", "FA Cup Semi-Final").
function compLabel(m) {
  let r = m.round || "";
  if (r === "Final" || r === "Semi-Final") return `${m.competition} ${r}`;
  if (!/^Play-Off/i.test(r)) return m.competition || "";
  return `${m.competition} ${r.replace(/\s*—\s*(First|Second) Leg/i, (_, w) => `, ${w === "First" ? "1st" : "2nd"} leg`)}`;
}
function crest(team, cls = "") {
  let url = CRESTS_ON && CRESTS[team];
  return `<span class="cbadge ${cls}" title="${EA(team)}">${shieldSvg(team)}${url ? `<img src="${EA(url)}" alt="" loading="lazy" referrerpolicy="no-referrer" onload="this.parentNode.classList.add('ok')" onerror="this.remove()">` : ""}</span>`;
}
function flag(code) {
  let k = String(code || "").toUpperCase();
  if (!k) return "";
  let f = FLAGS[k];
  if (!f) return `<span class="flag-svg flag-code" title="${EA(k)}">${E(k)}</span>`;
  return `<img class="flag-svg" src="assets/flags/${f[0]}.svg" alt="${EA(f[1])}" title="${EA(f[1])}" width="30" height="20" loading="lazy">`;
}
function T(h, r) {
  return `<table class="table"><thead><tr>${h.map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${r.join("")}</tbody></table>`;
}
function sort(root) {
  root.querySelectorAll("th").forEach(
    (th, i) =>
      (th.onclick = () => {
        let b = th.closest("table").tBodies[0],
          r = [...b.rows],
          a = th.dataset.d !== "a";
        th.dataset.d = a ? "a" : "d";
        r.sort(
          (x, y) =>
            (a ? 1 : -1) *
            (x.cells[i]?.textContent || "").localeCompare(y.cells[i]?.textContent || "", undefined, {
              numeric: true,
            }),
        );
        r.forEach((x) => b.appendChild(x));
      }),
  );
}
function mk(v) {
  let m = String(v).match(/(\d+)(?:\+(\d+))?/);
  return m ? +m[1] * 100 + +(m[2] || 0) : 99999;
}
// Every player with the games they played in and the goals they scored, worked out from the line-ups
// in the match data, so the site does not have to download a second copy of every line-up.
function buildPlayers(matches) {
  let P = new Map(),
    get = (n) => P.get(n) || (P.set(n, { name: n, cov: [], opp: [], goals: [] }), P.get(n));
  for (let m of matches) {
    for (let [side, team, other] of [
      [m.hp, m.home, m.away],
      [m.ap, m.away, m.home],
    ])
      for (let p of side) {
        if (!p.name) continue;
        if (p.kind === "cov")
          get(p.name).cov.push({ id: m.id, date: m.date, season: m.season, opp: m.opponent, comp: p.comp || m.competition, role: p.role, min: p.minutes });
        else get(p.name).opp.push({ id: m.id, date: m.date, team, opp: other, role: p.role, on: p.on });
      }
    for (let e of m.events)
      if (e.icon === "⚽" && !e.og && e.player)
        get(e.player).goals.push({ id: m.id, date: m.date, team: e.team, opp: e.team === m.home ? m.away : m.home, min: e.min });
  }
  return [...P.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}
// Position codes in data/positions.json: name and group. DF, MF and FW are for players whose exact position I couldn't
// find; FB and WG are full backs and wingers whose side isn't known.
const POS_NAMES = {
  GK: ["Goalkeeper", "Goalkeepers"],
  RB: ["Right back", "Defenders"],
  LB: ["Left back", "Defenders"],
  FB: ["Full back", "Defenders"],
  CB: ["Centre back", "Defenders"],
  DF: ["Defender", "Defenders"],
  DM: ["Defensive midfielder", "Midfielders"],
  CM: ["Central midfielder", "Midfielders"],
  AM: ["Attacking midfielder", "Midfielders"],
  RM: ["Right midfielder", "Midfielders"],
  LM: ["Left midfielder", "Midfielders"],
  MF: ["Midfielder", "Midfielders"],
  RW: ["Right winger", "Forwards"],
  LW: ["Left winger", "Forwards"],
  WG: ["Winger", "Forwards"],
  ST: ["Striker", "Forwards"],
  FW: ["Forward", "Forwards"],
};
function posCodes(name) {
  return (POSITIONS[name] || "").split(" ").filter((c) => POS_NAMES[c]);
}
// "Left back, centre back", or "" for a player with no position recorded
function posText(name) {
  return posCodes(name)
    .map((c, i) => (i ? POS_NAMES[c][0].toLowerCase() : POS_NAMES[c][0]))
    .join(", ");
}
function start() {
  const senior = DB.matches.filter((m) => m.category === "Coventry City game"),
    youth = DB.matches.filter((m) => m.category === "Coventry Youth"),
    other = DB.matches.filter((m) => m.category === "Other"),
    seasons = [...new Set(senior.map((m) => m.season))];
  function pLink(x) {
    return `<span class="link" data-player="${EA(x.name)}">${E(x.name)}</span>`;
  }
  function ev(m, t) {
    return `<div class="box"><h3>${crest(t)}${E(t)}</h3>${
      m.events
        .filter((x) => x.team === t)
        .sort((a, b) => mk(a.min) - mk(b.min))
        .map(
          (x) =>
            `<div class="event"><span>${x.icon}</span><span>${E(x.player)}${x.staff ? ` (${x.staff})` : ""}${x.pen ? " (pen)" : ""}${x.og ? " (OG)" : ""}</span><span>${E(x.min)}′</span></div>`,
        )
        .join("") || '<div class="event"><span></span><span>No recorded events</span></div>'
    }</div>`;
  }
  // Every manager with the games I saw them in charge of. Joint managers are held as "A / B" and each get the game.
  const MANAGERS = {};
  [...DB.matches]
    .sort((a, b) => a.iso.localeCompare(b.iso) || a.id.localeCompare(b.id))
    .forEach((m) =>
      [
        [m.hm, m.home, m.away, +m.hs, +m.as],
        [m.am, m.away, m.home, +m.as, +m.hs],
      ].forEach(([names, team, opp, f, a]) =>
        (names ? names.split(" / ") : []).forEach((n) =>
          (MANAGERS[n] ||= []).push({ m, team, opp, f, a, r: f > a ? "W" : f < a ? "L" : "D" }),
        ),
      ),
    );
  // Managers who share a name with a different person I saw play, so their pages must not be joined
  const NOT_THE_PLAYER = ["Joe Edwards", "Luke Williams", "Peter Taylor"];
  function samePerson(n) {
    return !!MANAGERS[n] && !NOT_THE_PLAYER.includes(n) && DB.players.some((p) => p.name === n);
  }
  function mgLink(n) {
    return `<span class="link" data-manager="${EA(n)}">${E(n)}</span>`;
  }
  // Every referee with the games I saw them take charge of. r is Coventry's result ("" when Coventry weren't playing);
  // y and red are the cards shown. As in the workbook, a second yellow is a booking and a sending-off.
  const REFEREES = {};
  [...DB.matches]
    .sort((a, b) => a.iso.localeCompare(b.iso) || a.id.localeCompare(b.id))
    .forEach((m) => {
      if (!m.referee) return;
      let home = /^Coventry City\b/.test(m.home),
        f = home ? +m.hs : +m.as,
        a = home ? +m.as : +m.hs,
        x = { m, r: "", y: 0, red: 0, covY: 0, covRed: 0 };
      if (home || /^Coventry City\b/.test(m.away)) x.r = f > a ? "W" : f < a ? "L" : "D";
      for (let e of m.events || []) {
        let cov = /^Coventry City\b/.test(e.team);
        if (e.icon.includes("🟨")) x.y++, cov && x.covY++;
        if (e.icon.includes("🟥")) x.red++, cov && x.covRed++;
      }
      (REFEREES[m.referee] ||= []).push(x);
    });
  function rfLink(n) {
    return `<span class="link" data-referee="${EA(n)}">${E(n)}</span>`;
  }
  function lu(m, t, a) {
    let pairs = SUBS[m.id] || [],
      onFor = (x) => pairs.find((q) => q[0] === x.name && a.some((y) => y.name === q[1])),
      offFor = (x) => pairs.find((q) => q[1] === x.name && a.some((y) => y.name === q[0])),
      offMin = (x) => offFor(x)?.[2] || x.off,
      swapFor = (x) => (onFor(x) ? `<small class="swap">for ${E(onFor(x)[1])}</small>` : ""),
      offAgain = (x) => (offFor(x) ? `<br>🔽 ${E(offFor(x)[2])}′` : "");
    let s = a.filter((x) => x.role === "Starter"),
      u = a.filter((x) => String(x.role).includes("Used")),
      n = a.filter((x) => String(x.role).includes("Unused")),
      full = m.aet ? 120 : 90,
      // more opposition changes than players known to have gone off: don't claim anyone played the full game
      full_opp = a.filter(offMin).length < u.length ? "" : full + " min",
      boss = t === m.home ? m.hm : m.am;
    return `<div class="teamline"><h3>${crest(t)}${E(t)}</h3><h4>${String(boss).includes(" / ") ? "Managers" : "Manager"}</h4><div class="player"><span>${boss ? boss.split(" / ").map(mgLink).join(" and ") : "Not recorded"}</span></div><h4>Starting XI</h4>${s.map((x) => `<div class="player"><span>${pLink(x)}</span><span>${offMin(x) ? "🔽 " + E(offMin(x)) + (/^\d/.test(offMin(x)) ? "′" : "") : x.kind === "cov" ? E(x.minutes) + " min" : full_opp}</span></div>`).join("") || "<p>Lineup not recorded.</p>"}<h4>Substitutes</h4>${[...u, ...n].map((x) => `<div class="player"><span>${pLink(x)}${swapFor(x)}</span><span>${String(x.role).includes("Used") ? (x.on || x.kind === "cov" ? "🔼 " + E(onFor(x)?.[2] || x.on || Math.max(0, full - (+x.minutes || 0))) + "′" : "🔼 Used") + offAgain(x) : "Unused"}</span></div>`).join("") || "<p>No bench recorded.</p>"}</div>`;
  }
  function card(m) {
    return `<details class="match ${m.wdl}" id="${m.id}"><summary><span><b>${E(m.date)}</b>${pcam(m)}<br><span class="sub">${E(compLabel(m))}</span></span><b class="mt mh">${E(m.home)}${crest(m.home)}</b><span class="score">${m.hs}–${m.as}</span><b class="mt">${crest(m.away)}${E(m.away)}</b></summary><div class="detail"><div class="events">${ev(m, m.home)}${ev(m, m.away)}</div><h3 style="margin-top:14px">Lineups</h3><div class="lineups">${lu(m, m.home, m.hp)}${lu(m, m.away, m.ap)}</div><table class="facts"><tr><th>Home team</th><td>${E(m.home)}</td></tr><tr><th>Away team</th><td>${E(m.away)}</td></tr><tr><th>Competition</th><td>${compLink(m)}</td></tr><tr><th>Round / Stage</th><td>${E(m.round)}</td></tr><tr><th>Ground</th><td>${gLink(m.stadium)}</td></tr><tr><th>Location</th><td>${E(m.location)}</td></tr><tr><th>Attendance</th><td>${Number(m.attendance).toLocaleString()}</td></tr><tr><th>Referee</th><td>${E(m.referee) || "—"}</td></tr><tr><th>Kick-off</th><td>${E(m.kickoff)}</td></tr><tr><th>Match ID</th><td>${m.id}</td></tr></table></div></details>`;
  }
  const TAB_ICONS = { home: "🏠", seasons: "📅", year: "🎉", collection: "🎟️", milestones: "🎯", myxi: "📋", promotion: "🏆", teams: "🛡️", grounds: "🏟️", players: "👕", connections: "🔗", mostclubs: "🧳", youth: "🌱", other: "⚽", records: "🏅", stats: "📊", memoriam: "🕯️" };
  const tabs = [
    ["home", "Overview"],
    ["seasons", "Seasons"],
    ["year", "My Years"],
    ["collection", "My Collection"],
    ["milestones", "Milestone Games"],
    ["myxi", "My Coventry XI"],
    ["promotion", "Promotion Season"],
    ["teams", "Teams"],
    ["grounds", "Teams & Grounds"],
    ["players", "All Players"],
    ["connections", "Coventry Connections"],
    ["mostclubs", "Well-Travelled Players"],
    ["youth", "Youth"],
    ["other", "Other Games"],
    ["records", "Records"],
    ["stats", "Statistics"],
    ["memoriam", "In Memoriam"],
    ["add", "＋ Add Match"],
  ];
  // The menu, like the film site's. GROUPS holds every tab but Overview and Add Match, so a new tab needs
  // a line in it. Laptop: Overview, then a drop-down per group. Phones (≤850px): the four BAR tabs and
  // "More" along the bottom; More opens a panel with the same groups.
  const BAR = [["home", "Home"], ["seasons", "Seasons"], ["grounds", "Grounds"], ["players", "Players"]];
  const GROUPS = {
    Matches: ["seasons", "other", "youth"],
    "Teams & people": ["teams", "grounds", "players", "connections", "mostclubs", "memoriam"],
    "My football": ["promotion", "year", "collection", "milestones", "myxi"],
    "Facts & figures": ["records", "stats"],
  };
  const tabName = (id) => E(tabs.find((x) => x[0] === id)[1]);
  const groupTabs = (ids) => ids.map((id) => `<button data-t="${id}"><i>${TAB_ICONS[id]}</i>${tabName(id)}</button>`).join("");
  $("nav").innerHTML =
    `<button class="on" data-t="home">${TAB_ICONS.home} ${tabName("home")}</button>` +
    Object.entries(GROUPS)
      .map(([h, ids]) => `<div class="dd"><button class="dd-b" aria-expanded="false">${E(h)}</button><div class="dd-list">${groupTabs(ids)}</div></div>`)
      .join("") +
    `<button class="add" data-t="add">${tabName("add")}</button>`;
  $("main").innerHTML =
    tabs.map((x) => `<section id="${x[0]}" class="${x[0] === "home" ? "" : "hide"}"></section>`).join("") +
    `<section id="player" class="hide"></section><section id="match" class="hide"></section><section id="ground" class="hide"></section><section id="comp" class="hide"></section><section id="manager" class="hide"></section><section id="referee" class="hide"></section>`;
  document.body.insertAdjacentHTML(
    "beforeend",
    `<div class="scrim" id="scrim"></div><div class="moremenu" id="more">${Object.entries(GROUPS)
      .map(
        ([h, ids]) =>
          `<section><h4>${E(h)}</h4>${groupTabs(ids)}</section>`,
      )
      .join(
        "",
      )}</div><nav class="tabbar" id="tabbar" aria-label="Main pages">${BAR.map(([id, name]) => `<button data-t="${id}"><i>${TAB_ICONS[id]}</i>${name}</button>`).join("")}<button id="moreBtn" aria-expanded="false" aria-controls="more"><i>☰</i>More</button></nav>`,
  );
  function openMore(on) {
    document.documentElement.classList.toggle("more-open", on);
    $("moreBtn").setAttribute("aria-expanded", on);
  }
  // Opens one drop-down in the laptop menu and closes the rest; no argument closes them all
  function openDrop(dd) {
    $("nav")
      .querySelectorAll(".dd")
      .forEach((d) => {
        d.classList.toggle("open", d === dd);
        d.firstChild.setAttribute("aria-expanded", d === dd);
      });
  }
  // Highlights a tab wherever the menu shows it: top bar, bottom bar and More panel
  function markTab(x) {
    document.querySelectorAll("#nav button, #tabbar button, #more button").forEach((b) => b.classList.toggle("on", b.dataset.t === x));
    $("nav")
      .querySelectorAll(".dd")
      .forEach((d) => d.firstChild.classList.toggle("on", !!d.querySelector(".on")));
    $("moreBtn").classList.toggle("on", !!TAB_ICONS[x] && !BAR.some((b) => b[0] === x));
  }
  $("moreBtn").onclick = () => openMore(!document.documentElement.classList.contains("more-open"));
  $("scrim").onclick = () => openMore(false);
  document.addEventListener("keydown", (e) => e.key === "Escape" && (openMore(false), openDrop()));
  document.addEventListener("click", (e) => {
    let dd = e.target.closest(".dd-b")?.parentNode;
    openDrop(dd && !dd.classList.contains("open") ? dd : undefined);
  });
  $("tabbar").addEventListener("click", tabClick);
  $("more").addEventListener("click", tabClick);
  // Back button lives in the sticky menu bar, so it is always on screen on every tab and page
  $("nav").insertAdjacentHTML(
    "afterbegin",
    `<span class="backbar hide"><button id="goBack" title="Go back to the last tab or page you were on">← Back</button></span>`,
  );
  // Each tab is drawn the first time it is opened, not when the site loads: drawing all of them
  // up front was most of the wait on a phone. A tab registers its first drawing with
  // onFirstOpen(); anything that reads a tab's contents must call drawTab() first.
  const UNDRAWN = {};
  function onFirstOpen(v, draw) {
    UNDRAWN[v] = draw;
  }
  function drawTab(v) {
    let draw = UNDRAWN[v];
    delete UNDRAWN[v];
    if (draw) draw();
  }
  function tab(x) {
    drawTab(x);
    markTab(x);
    document.querySelectorAll("main>section").forEach((s) => s.classList.toggle("hide", s.id !== x));
  }
  function tabClick(e) {
    let b = e.target.closest("button[data-t]");
    if (!b) return;
    openMore(false);
    go({ v: b.dataset.t, s: curSub[b.dataset.t] });
    // the bottom bar is in reach all the way down a page, so a tap on the open tab goes back to its top
    if (b.closest("#tabbar, #more")) window.scrollTo(0, 0);
  }
  $("nav").onclick = tabClick;
  // Sub-tabs inside a tab (Records › Players, a season, ...) are history entries too.
  // attr = the button attribute, def = what the tab opens on, show = draws that sub-tab
  const SUB = {
    seasons: { attr: "data-season", def: () => seasons[0], show: (v) => season(v) },
    year: { attr: "data-year", def: () => YEARS[0], show: (v) => yearView(v) },
    grounds: {
      attr: "data-g",
      def: () => "clubs",
      show: (v) => (gview(v), onTab($("grounds"), "data-g", v)),
    },
    other: {
      attr: "data-og",
      def: () => "date",
      show: (v) => ((ogroup = v), ($("other").innerHTML = otherView())),
    },
    records: { attr: "data-r", def: () => "headline", show: (v) => records(v) },
    stats: { attr: "data-s", def: () => "overview", show: (v) => stats(v) },
  };
  const curSub = {};
  const subLabel = (v, x) => (
    drawTab(v),
    $(v)
      .querySelector(`[${SUB[v].attr}="${CSS.escape(x)}"]`)
      ?.childNodes[0]?.textContent.trim() || x
  );
  // ---- Browser history: every tab, player page and match page is a history entry, so the
  // site's Back button (and the browser's) returns to the last tab or page you were on.
  // URLs: #seasons, #teams/<team>, #player/<name>, #MATCH-000123 (shareable / bookmarkable)
  const TABNAME = Object.fromEntries(tabs.map((x) => [x[0], x[1].replace("＋ ", "")]));
  function hashFor(s) {
    if (s.v === "match") return "#" + s.a;
    if (s.v === "player") return "#player/" + encodeURIComponent(s.a);
    if (s.v === "ground") return "#ground/" + encodeURIComponent(s.a);
    if (s.v === "manager") return "#manager/" + encodeURIComponent(s.a);
    if (s.v === "referee") return "#referee/" + encodeURIComponent(s.a);
    if (s.v === "comp") return "#comp/" + encodeURIComponent(s.a) + (s.m ? "/" + s.m : "");
    if (s.v === "collection") return "#collection/" + (s.a || "tickets");
    if (s.v === "teams" && s.q) return "#teams/" + encodeURIComponent(s.q);
    if (SUB[s.v] && s.s && s.s !== SUB[s.v].def()) return "#" + s.v + "/" + encodeURIComponent(s.s);
    return s.v === "home" ? location.pathname + location.search : "#" + s.v;
  }
  function parseHash(h = location.hash) {
    h = h.slice(1);
    let [v, ...rest] = h.split("/"),
      a = decodeURIComponent(rest.join("/"));
    if (h.startsWith("MATCH-")) return MID[h] ? { v: "match", a: h } : { v: "home" };
    if (v === "player") return DB.players.some((x) => x.name === a) ? { v, a } : { v: "players" };
    if (v === "ground") return isGround(a) ? { v, a } : { v: "grounds", s: "grounds" };
    if (v === "manager") return MANAGERS[a] ? { v, a } : { v: "home" };
    if (v === "referee") return REFEREES[a] ? { v, a } : { v: "stats", s: "referees" };
    if (v === "comp") {
      let m = rest.length > 1 && ["senior", "all"].includes(rest.at(-1)) ? rest.pop() : undefined;
      a = decodeURIComponent(rest.join("/"));
      return isComp(a) ? { v, a, m } : { v: "stats", s: "competitions" };
    }
    if (v === "collection") return { v, a: COLLECTION[a] ? a : "tickets" };
    if (v === "teams" && a) return { v, q: a };
    if (SUB[v] && a) drawTab(v);
    if (SUB[v] && a) return $(v).querySelector(`[${SUB[v].attr}="${CSS.escape(a)}"]`) ? { v, s: a } : { v };
    return TABNAME[v] ? { v } : { v: "home" };
  }
  function labelFor(s) {
    if (s.v === "match") {
      let m = MID[s.a];
      return m ? `${m.home} ${m.hs}–${m.as} ${m.away}` : "match";
    }
    if (s.v === "player" || s.v === "ground" || s.v === "referee") return s.a;
    if (s.v === "manager") return s.a + (samePerson(s.a) ? " (manager)" : "");
    if (s.v === "comp") return s.a + (s.m === "all" ? " (all games)" : "");
    if (s.v === "collection") return COLLECTION[s.a || "tickets"].title;
    if (s.v === "teams" && s.q) return s.q;
    if (SUB[s.v] && s.s && s.s !== SUB[s.v].def()) return `${TABNAME[s.v]} › ${subLabel(s.v, s.s)}`;
    return TABNAME[s.v] || "Overview";
  }
  function render(s) {
    if (s.v === "match") matchPage(MID[s.a]);
    else if (s.v === "player") playerPage(s.a);
    else if (s.v === "ground") groundPage(s.a);
    else if (s.v === "manager") managerPage(s.a);
    else if (s.v === "referee") refereePage(s.a);
    else if (s.v === "comp") compPage(s.a, s.m);
    else if (s.v === "collection") collectionPage(s.a || "tickets");
    else if (s.v === "teams" && s.q) {
      tab("teams");
      $("tq").value = s.q;
      teams();
      let d = $("tt").querySelector(".tile");
      if (d) d.open = true;
      window.scrollTo(0, 0);
    } else {
      tab(s.v);
      let sub = SUB[s.v];
      if (sub) {
        let want = s.s || sub.def();
        if ((curSub[s.v] || sub.def()) !== want) sub.show(want);
        curSub[s.v] = want;
      }
    }
    let h = history.state || s,
      bb = $("goBack");
    bb.textContent = "← Back to " + (h.n ? String(h.from).replace(/ \(b\. \d{4}\)/g, "") : "Overview");
    bb.parentNode.classList.toggle("hide", !h.n && s.v === "home");
  }
  function go(s) {
    let cur = history.state || parseHash();
    if (hashFor(s) === hashFor(cur) && !["match", "player", "ground", "comp", "manager", "referee"].includes(s.v)) return render(s);
    history.replaceState({ ...cur, y: window.scrollY }, "", location.href);
    history.pushState({ ...s, n: (cur.n || 0) + 1, from: labelFor(cur) }, "", hashFor(s));
    render(s);
    if (s.v !== cur.v && !["match", "player", "ground", "comp", "manager", "referee"].includes(s.v)) window.scrollTo(0, 0);
  }
  window.addEventListener("popstate", (e) => {
    openMore(false);
    openDrop();
    let s = e.state || parseHash();
    if (!e.state) history.replaceState({ ...s, n: 0 }, "", location.href);
    render(s);
    setTimeout(() => window.scrollTo(0, s.y || 0), 10);
  });
  $("goBack").onclick = () => {
    if (history.state?.n) history.back();
    else go({ v: "home" });
  };
  // Next 5 games: Coventry fixtures plus any extra games, in date order, from today on
  // My history against an upcoming opponent (or between the two teams of an extra game)
  function oppHistory(f, venue) {
    if (!f.home) return "<p>Opponent not known yet.</p>";
    let link = (m) =>
        `<a href="#${m.id}">${E(m.date)} · ${E(m.home)} ${m.hs}–${m.as} ${E(m.away)}</a> <span class="sub">${E(compLabel(m))}</span>`,
      cov = f.home === "Coventry City" || f.away === "Coventry City",
      opp = f.home === "Coventry City" ? f.away : f.home,
      rows = (ms) => ms.map((m) => `<p class="hist ${m.wdl || ""}">${link(m)}</p>`).join(""),
      rec = (ms) => {
        let w = ms.filter((m) => m.wdl === "W").length,
          d = ms.filter((m) => m.wdl === "D").length,
          l = ms.filter((m) => m.wdl === "L").length,
          gf = ms.reduce((a, m) => a + +m.cg, 0),
          ga = ms.reduce((a, m) => a + +m.og, 0);
        return `Played ${ms.length} · W${w} D${d} L${l} · goals ${gf}–${ga}`;
      };
    if (cov) {
      let ms = DB.matches.filter((m) => m.cov && m.opponent === opp),
        here = ms.filter((m) => m.stadium === venue),
        other = DB.matches.filter((m) => !m.cov && (m.home === opp || m.away === opp));
      return (
        `<h3>My Coventry games against ${E(opp)}</h3>` +
        (ms.length
          ? `<p><b>${rec(ms)}</b>${here.length && here.length !== ms.length ? `<br><span class="sub">At ${gLink(venue)}: ${rec(here)}</span>` : ""}</p>${rows(ms)}`
          : `<p>I haven't seen Coventry play ${E(opp)} yet.</p>`) +
        (other.length ? `<h4>Other games I've seen ${E(opp)} in</h4>${rows(other)}` : "")
      );
    }
    let both = DB.matches.filter(
        (m) => [m.home, m.away].includes(f.home) && [m.home, m.away].includes(f.away),
      ),
      each = [f.home, f.away].map((t) => [t, DB.matches.filter((m) => m.home === t || m.away === t)]);
    return (
      (both.length
        ? `<h3>Previous meetings I've seen</h3>${rows(both)}`
        : "<p>I haven't seen these two teams play each other.</p>") +
      each
        .map(
          ([t, ms]) =>
            `<h4>${E(t)}: seen ${ms.length} time${ms.length === 1 ? "" : "s"}</h4>${rows(ms.filter((m) => !both.includes(m)))}`,
        )
        .join("")
    );
  }
  // Games in data/fixtures.json from a date on that aren't in the match list yet, in date order
  function fixturesFrom(date) {
    let logged = new Set(DB.matches.map((m) => m.iso + "|" + m.home + "|" + m.away));
    return [
      ...(FIXTURES.coventry || []).map((f) => ({ ...f, kind: "cov" })),
      ...(FIXTURES.extra || []).map((f) => ({ ...f, kind: "extra" })),
    ]
      .filter((f) => f.date >= date && !logged.has(f.date + "|" + f.home + "|" + f.away))
      .sort((a, b) => (a.date + (a.ko || "")).localeCompare(b.date + (b.ko || "")));
  }
  function nextMatches(n = 5) {
    let today = new Date().toISOString().slice(0, 10),
      home = "Coventry Building Society Arena",
      ground = (club) => DB.grounds.find((g) => g.club === club),
      list = fixturesFrom(today).slice(0, n);
    if (!list.length) return "";
    let rows = list.map((f) => {
      let d = new Date(f.date + "T12:00:00"),
        day = d.toLocaleDateString("en-GB", {
          weekday: "short",
          day: "2-digit",
          month: "short",
          year: "numeric",
        }),
        venue = f.venue || (f.home === "Coventry City" ? home : ground(f.home)?.stadium || ""),
        seen = DB.matches.some((m) => m.stadium === venue),
        // New opposition = a team never seen in any logged game; New visitor = a team never seen
        // at a Coventry home game (neutral Wembley games don't count). Other games check both teams.
        opps = f.kind === "extra" ? [f.home, f.away] : [f.home === "Coventry City" ? f.away : f.home],
        newOpp = opps.filter((t) => t && !DB.matches.some((m) => m.home === t || m.away === t)),
        newVisitor =
          f.kind === "cov" &&
          f.home === "Coventry City" &&
          f.away &&
          !DB.matches.some((m) => m.home === "Coventry City" && m.away === f.away && !/Wembley/i.test(m.stadium)),
        notes =
          (venue && !seen ? '<span class="tag new">New ground</span>' : "") +
          (newOpp.length
            ? `<span class="tag new" title="Never seen ${EA(newOpp.join(" or "))} before">New opposition${f.kind === "extra" && newOpp.length < 2 ? ": " + E(newOpp[0]) : ""}</span>`
            : "") +
          (newVisitor ? `<span class="tag new" title="${EA(f.away)} have never been seen at a Coventry home game">New visitor</span>` : ""),
        tag =
          f.kind === "extra"
            ? '<span class="tag extra">Other game</span>'
            : f.away === "Coventry City"
              ? '<span class="tag away">Away</span>'
              : f.home === "Coventry City"
                ? '<span class="tag home">Home</span>'
                : "",
        teams = f.home
          ? `<b class="nteam">${crest(f.home)}${E(f.home)}</b><span class="score">v</span><b class="nteam">${crest(f.away)}${E(f.away)}</b>`
          : `<b>${E(f.note || "Opponent to be confirmed")}</b><span></span><b></b>`;
      return `<details class="next-d"><summary class="next"><span><b>${E(day)}</b>${f.ko ? " · " + E(f.ko) : ""}<br><span class="sub">${E(f.competition || "")}</span></span>${teams}<span class="sub">${tag}${gLink(venue)}${notes ? `<br>${notes}` : ""}</span></summary><div class="detail">${oppHistory(f, venue)}</div></details>`;
    });
    return `<h2 style="margin-top:16px">Next ${list.length} matches</h2>${rows.join("")}<p class="meta">Kick-off times are UK time and can move for TV. Fixtures checked ${E(FIXTURES.checked || "")}. To add another game, put it under "extra" in data/fixtures.json.</p>`;
  }
  // ---- On this day: games from today's day/month in past years, worked out from the browser's date
  // (?otd=MM-DD previews another day). Only this exact day; nothing at all is shown on a day with no games (Carl's choice).
  function onThisDay() {
    let now = new Date(),
      q = /[?&]otd=(\d\d)-(\d\d)/.exec(location.search),
      mm = q ? +q[1] : now.getMonth() + 1,
      dd = q ? +q[2] : now.getDate(),
      yr = now.getFullYear(),
      md = String(mm).padStart(2, "0") + "-" + String(dd).padStart(2, "0"),
      dayName = new Date(2000, mm - 1, dd).toLocaleDateString("en-GB", { day: "numeric", month: "long" }),
      past = DB.matches.filter((m) => m.iso && +m.iso.slice(0, 4) < yr),
      ago = (m) => {
        let n = yr - +m.iso.slice(0, 4);
        return `<span class="otd-ago"><b>${n}</b> year${n === 1 ? "" : "s"} ago</span>`;
      },
      row = (m) => `<div class="otd-row">${ago(m)}${card(m)}</div>`,
      byNewest = (a, b) => (a.iso < b.iso ? 1 : -1),
      hits = past.filter((m) => m.iso.slice(5) === md).sort(byNewest),
      head = `<h2 class="otd-h">📆 On this day <span class="otd-day">${E(dayName)}</span></h2>`;
    if (hits.length)
      return `${head}<p class="meta">${hits.length === 1 ? "One game" : hits.length + " games"} I went to on ${E(dayName)} in years gone by.</p>${hits.map(row).join("")}`;
    return "";
  }
  {
    let st = document.createElement("style");
    st.textContent =
      ".otd-h{display:flex;align-items:baseline;gap:10px;margin-top:6px}.otd-day{font:bold 13px Arial;color:#fff;background:#1a6f9f;border-radius:12px;padding:3px 10px}.otd-row{display:grid;grid-template-columns:86px 1fr;gap:8px;align-items:start}.otd-row .match{margin:7px 0}.otd-ago{margin-top:7px;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:52px;border-radius:6px;background:#0d3b5c;color:#cde6f4;font-size:11px;line-height:1.1}.otd-ago b{font:bold 22px Georgia;color:#fff}@media(max-width:850px){.otd-row{grid-template-columns:62px 1fr}}";
    document.head.appendChild(st);
    // refresh just after midnight so a page left open moves on to the new day
    let n = new Date(),
      ms = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 0, 0, 5) - n,
      tick = () => {
        let el = $("otd");
        if (el) el.innerHTML = onThisDay();
        setTimeout(tick, 864e5);
      };
    setTimeout(tick, ms);
  }
  function overview() {
    let teamCount = new Set(DB.matches.flatMap((m) => [m.home, m.away])).size;
    return `<h2>Overview</h2><div class="cards stat-cards">${[
      [senior.length, "Senior matches", "⚽", "Coventry first-team games"],
      [DB.players.length.toLocaleString(), "Players", "👥", "Seen in the flesh"],
      [teamCount, "Teams", "🛡️", "Clubs and countries"],
      [DB.grounds.filter((g) => g.visited).length + "/92", "Grounds", "🏟️", "League grounds visited"],
      [DB.matches.length, "All matches", "📅", "Every game I've been to"],
    ]
      .map(
        (x) =>
          `<div class="card"><span class="ico">${x[2]}</span><div><div class="big">${x[0]}</div><b>${x[1]}</b><div class="sub">${x[3]}</div></div></div>`,
      )
      .join(
        "",
      )}</div><div id="otd">${onThisDay()}</div><h2>Recent Coventry senior matches</h2>${senior.slice(0, 5).map(card).join("")}${nextMatches()}<p class="meta">Data updated ${E(DB.built || "")}${DB.source ? " from " + E(DB.source) : ""} · latest match ${E(DB.matches[0]?.date)}</p>`;
  }
  {
    let yrs = DB.matches.map((m) => m.iso).sort();
    $("hstats").innerHTML = [
      [DB.matches.length, "games"],
      [DB.grounds.filter((g) => g.visited).length + "/92", "grounds"],
      ["Since " + yrs[0].slice(0, 4), ""],
    ]
      .map((x) => `<span><b>${x[0]}</b> ${x[1]}</span>`)
      .join("");
  }
  $("home").innerHTML = overview();
  // ---- Seasons tab
  const ALL_SEASONS = (() => {
    let first = +seasons[seasons.length - 1].slice(0, 4),
      last = +seasons[0].slice(0, 4),
      out = [];
    for (let y = last; y >= first; y--) out.push(`${y}/${String(y + 1).slice(2)}`);
    return out;
  })();
  const FIRST_AT = (() => {
    let o = {};
    [...senior].sort((a, b) => a.iso.localeCompare(b.iso)).forEach((m) => (o[m.stadium] ||= m));
    return o;
  })();
  function seasonTally(ms) {
    let t = { g: ms.length, w: 0, d: 0, l: 0, gf: 0, ga: 0 };
    ms.forEach((m) => {
      t[m.wdl === "W" ? "w" : m.wdl === "D" ? "d" : "l"]++;
      t.gf += +m.cg;
      t.ga += +m.og;
    });
    return t;
  }
  function scorersLine(m) {
    let goals = (m.events || []).filter((e) => e.icon === "⚽"),
      side = (team) =>
        goals
          .filter((e) => e.team === team)
          .map((e) => `${E(e.player)}${e.pen ? " (pen)" : ""}${e.og ? " (og)" : ""} ${E(e.min)}′`)
          .join(", ");
    let h = side(m.home),
      a = side(m.away),
      bits = [h && `⚽ ${h}`, a && `⚽ ${a}`].filter(Boolean),
      att = +m.attendance ? `👥 ${Number(m.attendance).toLocaleString()}` : "";
    return bits.length || att
      ? `<div class="scorers"><span>${bits.join(" &nbsp;|&nbsp; ") || "&nbsp;"}</span><span>${gLink(m.stadium)}${att ? " · " + att : ""}</span></div>`
      : "";
  }
  function seasonCard(m) {
    return card(m).replace("</summary>", scorersLine(m) + "</summary>");
  }
  function seasonPills(cur) {
    return `<div class="spills">${ALL_SEASONS.map((s) => {
      let ms = senior.filter((m) => m.season === s),
        t = seasonTally(ms);
      return `<button data-season="${s}" class="${s === cur ? "on" : ""}${ms.length ? "" : " empty"}" ${ms.length ? "" : "disabled"} title="${ms.length ? `${t.g} games · W${t.w} D${t.d} L${t.l}` : "No games"}">${s.replace("/", "–")}${ms.length ? `<span class="mini"><i class="W" style="flex:${t.w}"></i><i class="D" style="flex:${t.d}"></i><i class="L" style="flex:${t.l}"></i></span>` : '<span class="mini"></span>'}</button>`;
    }).join("")}</div>`;
  }
  const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
  const MOVES = { promoted: ["▲", "Promoted"], relegated: ["▼", "Relegated"] },
    HOW = { champions: "as champions", "runners-up": "as runners-up", playoffs: "through the play-offs" };
  // Banner with Coventry's final league position. This is the whole season's table, not just the games I saw.
  function finishBanner(s, ms) {
    let f = FINISHES[s];
    if (!f) {
      if (s !== ALL_SEASONS[0]) return "";
      let divs = Object.values(FINISHES).map((x) => x.division),
        lg = ms.find((m) => divs.includes(m.competition));
      return `<div class="finish"><div class="fin-pos">–</div><div><b>${lg ? E(lg.competition) + ": season" : "Season"} in progress</b><div class="sub">Coventry's final league position will show here when the season ends.</div></div></div>`;
    }
    let mv = MOVES[f.move];
    return `<div class="finish ${mv ? f.move : ""}"><div class="fin-pos">${nth(f.pos)}</div><div><b>Coventry finished ${nth(f.pos)} of ${f.teams} in ${inDiv(f)}</b>${mv ? `<span class="fin-move">${mv[0]} ${mv[1]}${HOW[f.how] ? " " + HOW[f.how] : ""}</span>` : ""}<div class="sub">All ${f.p} league games: W${f.w} D${f.d} L${f.l} · goals ${f.gf}–${f.ga} · ${f.pts} points</div>${f.note ? `<div class="sub">${E(f.note)}</div>` : ""}${STORY?.season === s ? `<a class="st-open" href="#promotion">🏆 Read the story of the season</a>` : ""}</div></div>`;
  }
  // "the Championship", but "League One"
  function inDiv(f) {
    return (/^League /.test(f.division) ? "" : "the ") + E(f.division);
  }
  function finishLabel(s) {
    let f = FINISHES[s],
      mv = f && MOVES[f.move];
    return f
      ? `<span title="${EA(`${nth(f.pos)} in ${inDiv(f)}${mv ? ", " + mv[1].toLowerCase() : ""}`)}">${E(s)} <span class="fin-tag ${mv ? f.move : ""}">${nth(f.pos)}${mv ? " " + mv[0] : ""}</span></span>`
      : E(s);
  }
  function seasonCompare() {
    return chart(
      "Compare all seasons",
      ALL_SEASONS.map((s) => {
        let t = seasonTally(senior.filter((m) => m.season === s));
        return {
          label: s,
          html: finishLabel(s),
          parts: [
            ["W", t.w],
            ["D", t.d],
            ["L", t.l],
          ],
          value: t.g ? `${t.g} games · ${Math.round((100 * t.w) / t.g)}% won · ${t.gf}–${t.ga}` : "–",
        };
      }),
      { legend: wdlLegend() },
    ) + (Object.keys(FINISHES).length ? '<p class="sub">Bars are the games I saw. Beside each season is where Coventry finished in their division: ▲ promoted, ▼ relegated.</p>' : "");
  }
  function season(s) {
    let ms = senior.filter((m) => m.season === s),
      asc = [...ms].sort((a, b) => a.iso.localeCompare(b.iso)),
      t = seasonTally(ms),
      att = ms.filter((m) => +m.attendance),
      avg = att.length ? Math.round(att.reduce((a, m) => a + +m.attendance, 0) / att.length) : 0,
      miles = ms.reduce((a, m) => a + (+m.miles || 0), 0),
      newG = Object.values(FIRST_AT).filter((m) => m.season === s),
      homeN = ms.filter((m) => place(m) === "home").length,
      awayN = ms.filter((m) => place(m) === "away").length,
      margin = (m) => +m.cg - +m.og,
      bestW = [...ms].filter((m) => m.wdl === "W").sort((a, b) => margin(b) - margin(a) || +b.cg - +a.cg)[0],
      worstL = [...ms].filter((m) => m.wdl === "L").sort((a, b) => margin(a) - margin(b) || +b.og - +a.og)[0],
      crowd = [...att].sort((a, b) => +b.attendance - +a.attendance)[0],
      sc = {};
    ms.forEach((m) =>
      (m.events || [])
        .filter(
          (e) =>
            e.icon === "⚽" &&
            e.team === "Coventry City" &&
            !e.og &&
            !/not (yet )?identified|unknown/i.test(e.player),
        )
        .forEach((e) => (sc[e.player] = (sc[e.player] || 0) + 1)),
    );
    let top = Object.entries(sc).sort((a, b) => b[1] - a[1]),
      topN = top.length ? top.filter((x) => x[1] === top[0][1]) : [],
      mline = (m) => `<a href="#${m.id}">${E(m.home)} ${m.hs}–${m.as} ${E(m.away)}</a>`;
    $("seasonPicker").innerHTML = seasonPills(s);
    $("seasonBody").innerHTML = ms.length
      ? `<h2>${s.replace("/", "–")} season</h2>` +
        finishBanner(s, ms) +
        statCards([
          [t.g, "Coventry games", "⚽", homeAway(homeN, awayN, t.g)],
          [`W${t.w} D${t.d} L${t.l}`, "Record", "📊", `${Math.round((100 * t.w) / t.g)}% won`],
          [`${t.gf}–${t.ga}`, "Goals", "🥅", `${(t.gf / t.g).toFixed(2)} scored per game`],
          [
            newG.length,
            "New grounds",
            "🏟️",
            newG.length
              ? E(
                  newG
                    .map((m) => m.stadium)
                    .slice(0, 2)
                    .join(", "),
                ) + (newG.length > 2 ? "…" : "")
              : "none this season",
          ],
          [
            Math.round(miles).toLocaleString(),
            "Miles travelled",
            "🚗",
            avg ? `avg crowd ${avg.toLocaleString()}` : "",
          ],
        ]) +
        `<div class="form-wrap"><b>Form</b><div class="form">${asc
          .map(
            (m) =>
              `<a class="fchip ${m.wdl}" href="#${m.id}" title="${EA(m.date)} · ${E(m.home)} ${m.hs}–${m.as} ${E(m.away)}">${m.wdl}</a>`,
          )
          .join("")}</div><span class="sub">oldest → newest</span></div>` +
        `<div class="records season-hl">${[
          ["Best win", bestW && mline(bestW), bestW && `${E(bestW.date)} · ${E(bestW.competition)}`],
          ["Worst defeat", worstL && mline(worstL), worstL && `${E(worstL.date)} · ${E(worstL.competition)}`],
          [
            "Top scorer seen",
            topN.length ? topN.map((x) => plink(x[0])).join(", ") : null,
            topN.length ? `${topN[0][1]} goal${topN[0][1] === 1 ? "" : "s"}` : "",
          ],
          [
            "Biggest crowd",
            crowd && `<a href="#${crowd.id}">${Number(crowd.attendance).toLocaleString()}</a>`,
            crowd && `${E(crowd.home)} v ${E(crowd.away)} · ${gLink(crowd.stadium)}`,
          ],
          [
            "First-time grounds",
            newG.length ? newG.map((m) => `<a href="#${m.id}">${E(m.stadium)}</a>`).join(", ") : null,
            newG.length ? `${newG.length} new this season` : "",
          ],
        ]
          .filter((x) => x[1])
          .map(
            (x) =>
              `<div class="record"><h3>${x[0]}</h3><p>${x[1]}<span class="meta">${x[2] || ""}</span></p></div>`,
          )
          .join("")}</div>` +
        `<h3 class="sec">Games</h3>` +
        ms.map(seasonCard).join("") +
        seasonCompare()
      : `<h2>${s}</h2><p>No Coventry games seen this season.</p>` + seasonCompare();
    decorate($("seasonBody"));
  }
  onFirstOpen("seasons", () => {
    $("seasons").innerHTML = `<h2>Seasons</h2><div id="seasonPicker"></div><div id="seasonBody"></div>`;
    season(seasons[0]);
  });
  $("seasons").onclick = (e) => {
    let b = e.target.closest("[data-season]");
    if (b && !b.disabled) go({ v: "seasons", s: b.dataset.season });
  };
  // ---- Teams tab: every team I've seen, as tiles
  const MID = Object.fromEntries(DB.matches.map((m) => [m.id, m]));
  const LEAGUE_OF = Object.fromEntries(DB.teams.map((t) => [t.team, t.league]));
  const TEAMS = (() => {
    let o = {};
    for (let m of DB.matches)
      for (let [t, cc] of [
        [m.home, m.hc],
        [m.away, m.ac],
      ]) {
        let x = (o[t] ||= { team: t, cc, league: LEAGUE_OF[t] || "Other teams", ms: [] });
        x.ms.push(m);
      }
    return Object.values(o).map((x) => {
      let h = x.ms.filter((m) => m.cov && m.opponent === x.team),
        n = (r) => h.filter((m) => m.wdl === r).length;
      return {
        ...x,
        apps: x.ms.length,
        h2h: h.length,
        w: n("W"),
        d: n("D"),
        l: n("L"),
        gf: h.reduce((a, m) => a + +m.cg, 0),
        ga: h.reduce((a, m) => a + +m.og, 0),
        last: x.ms.reduce((a, m) => (m.iso > a ? m.iso : a), ""),
      };
    });
  })();
  function teamPlayers(team) {
    let out = [];
    for (let p of DB.players) {
      let apps = (team === "Coventry City" ? p.cov : p.opp.filter((x) => x.team === team)).filter(
          (x) => !/unused|unconfirmed|unverified/i.test(x.role),
        ).length,
        goals = p.goals.filter((g) => g.team === team).length;
      if (apps || goals) out.push({ name: p.name, apps, goals });
    }
    return out;
  }
  function wdlBar(t) {
    if (!t.h2h) return "";
    let w = (x) => (100 * x) / t.h2h;
    return `<div class="wdl-bar" title="W${t.w} D${t.d} L${t.l}"><i class="W" style="width:${w(t.w)}%"></i><i class="D" style="width:${w(t.d)}%"></i><i class="L" style="width:${w(t.l)}%"></i></div>`;
  }
  function teamsShell() {
    let rivals = TEAMS.filter((t) => t.team !== "Coventry City"),
      most = [...rivals].sort((a, b) => b.apps - a.apps)[0],
      pc = (t) => t.w / t.h2h,
      fav = rivals.filter((t) => t.h2h >= 3).sort((a, b) => pc(b) - pc(a) || b.h2h - a.h2h)[0],
      bogey = rivals.filter((t) => t.h2h >= 3).sort((a, b) => b.l / b.h2h - a.l / a.h2h || b.h2h - a.h2h)[0],
      lg = TEAMS.filter((t) => LEAGUE_OF[t.team]).length;
    return `<h2>Teams Seen</h2><div class="cards"><div class="card"><div class="big">${TEAMS.length}</div>Teams seen</div><div class="card"><div class="big">${lg}/92</div>Current league clubs seen</div><div class="card"><div class="big">${most.apps}</div>Most seen: ${E(most.team)}</div><div class="card"><div class="big">${fav ? Math.round(100 * pc(fav)) + "%" : "–"}</div>Best record v: ${E(fav?.team || "")}</div><div class="card"><div class="big">${bogey ? bogey.l + "/" + bogey.h2h : "–"}</div>Bogey team (losses): ${E(bogey?.team || "")}</div></div><div class="tools"><input id="tq" placeholder="Search team"><select id="td"><option value="">All divisions</option>${["Premier League", "Championship", "League One", "League Two", "Other teams"].map((l) => `<option>${l}</option>`).join("")}</select><select id="ts"><option value="apps">Most seen</option><option value="h2h">Most played v Coventry</option><option value="win">Best win rate v Coventry</option><option value="last">Most recently seen</option><option value="az">A–Z</option></select><span id="tn" class="sub"></span></div><div id="tt" class="tiles"></div>`;
  }
  function teams() {
    let q = $("tq").value.toLowerCase(),
      dv = $("td").value,
      so = $("ts").value,
      key = {
        apps: (a, b) => b.apps - a.apps,
        h2h: (a, b) => b.h2h - a.h2h,
        win: (a, b) => (b.h2h ? b.w / b.h2h : -1) - (a.h2h ? a.w / a.h2h : -1) || b.h2h - a.h2h,
        last: (a, b) => b.last.localeCompare(a.last),
        az: (a, b) => a.team.localeCompare(b.team),
      }[so],
      a = TEAMS.filter((t) => (!q || t.team.toLowerCase().includes(q)) && (!dv || t.league === dv)).sort(
        (x, y) => key(x, y) || x.team.localeCompare(y.team),
      );
    $("tn").textContent = `${a.length} team${a.length === 1 ? "" : "s"}`;
    $("tt").innerHTML = a
      .map(
        (t) =>
          `<details class="tile ${t.team === "Coventry City" ? "me" : t.h2h ? "done" : ""}" data-team="${EA(t.team)}"><summary><div class="tile-name">${crest(t.team)}${E(t.team)}${t.cc ? flag(t.cc) : ""}</div><div class="sub">${E(t.league)} · seen ${t.apps} time${t.apps === 1 ? "" : "s"} · last ${E(t.last.split("-").reverse().join("/"))}</div>${t.h2h ? `<div class="sub" style="margin-top:5px"><b>v Coventry:</b> P${t.h2h} W${t.w} D${t.d} L${t.l} · ${t.gf}–${t.ga}</div>${wdlBar(t)}` : t.team === "Coventry City" ? '<div class="pills"><span class="pill ok">My club</span></div>' : ""}</summary><div class="detail"></div></details>`,
      )
      .join("");
  }
  onFirstOpen("teams", () => {
    $("teams").innerHTML = teamsShell();
    $("tq").oninput = teams;
    $("td").onchange = teams;
    $("ts").onchange = teams;
    $("tt").addEventListener(
      "toggle",
      (e) => {
        let t = e.target;
        if (!t.open || t.dataset.done) return;
        t.dataset.done = 1;
        let name = t.dataset.team,
          ps = teamPlayers(name),
          top = [...ps].sort((a, b) => b.apps - a.apps).slice(0, 10),
          sc = ps
            .filter((p) => p.goals)
            .sort((a, b) => b.goals - a.goals)
            .slice(0, 10),
          list = (xs, f) =>
            xs
              .map(
                (p) =>
                  `<p class="hist"><span class="link" data-player="${EA(p.name)}">${E(p.name)}</span> <span class="sub">${f(p)}</span></p>`,
              )
              .join("") || "<p class='sub'>None recorded.</p>";
        t.querySelector(".detail").innerHTML =
          (name === "Coventry City"
            ? `<p>${DB.matches.filter((m) => m.cov).length} Coventry games seen.</p>`
            : oppHistory({ home: name, away: "Coventry City" }, "")) +
          `<div class="two"><div><h4>Players I've seen most for ${E(name)}</h4>${list(top, (p) => p.apps + " games")}</div><div><h4>Top scorers I've seen for ${E(name)}</h4>${list(sc, (p) => p.goals + " goal" + (p.goals === 1 ? "" : "s"))}</div></div>`;
      },
      true,
    );
    teams();
  });
  function groundProgress() {
    let total = DB.grounds.length,
      done = DB.grounds.filter((g) => g.visited).length,
      rows = DB.clubrows.filter((c) => c.club !== "Coventry City"),
      ha = rows.filter((c) => c.h && c.a).length,
      pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : 0);
    let bar = (label, sub, n, of, cls) =>
      `<div class="pg"><div class="pg-top"><b>${label}</b><span><b>${n}</b> / ${of} · ${pct(n, of)}%</span></div><div class="pg-bar"><div class="${cls}" style="width:${pct(n, of)}%"></div></div><div class="sub">${sub}</div></div>`;
    return `<div class="pg-wrap">${bar("92 Grounds", `${total - done} grounds still to visit`, done, total, "blue")}${bar("Home & Away", `Clubs I've seen Coventry play both at home and away · ${rows.length - ha} to go`, ha, rows.length, "green")}</div>`;
  }
  // ---- Grounds map (Teams & Grounds › Map): every ground I've been to, sized and coloured by
  // visits, plus the 92 Challenge grounds still to do. Positions: data/grounds-geo.json;
  // outlines: assets/map/shapes.json (loaded the first time the map opens).
  let MAPSHAPES = null,
    mapZone = "uk";
  const MAPBAND = [
    [1, "#9fd3ec", "1 visit"],
    [2, "#4fa9d6", "2–3"],
    [4, "#1a6f9f", "4–9"],
    [10, "#0b2f49", "10+"],
  ];
  function mapView() {
    let geo = GEO || {},
      visits = {};
    DB.matches.forEach((m) => {
      let v = (visits[m.stadium] ||= { n: 0, first: m, last: m, cov: 0 });
      v.n++;
      if (m.iso < v.first.iso) v.first = m;
      if (m.iso > v.last.iso) v.last = m;
      if (m.category === "Coventry City game") v.cov++;
    });
    let seen = Object.keys(visits),
      done = DB.grounds.filter((g) => g.visited).length,
      todo = DB.grounds.filter((g) => !g.visited),
      countries = new Set(DB.matches.map((m) => String(m.location).split(", ").pop())),
      home = geo["Coventry Building Society Arena"],
      far = home
        ? seen
            .filter((s) => geo[s])
            .map((s) => [s, distMiles(home, geo[s])])
            .sort((a, b) => b[1] - a[1])[0]
        : null,
      unplaced = seen.filter((s) => !geo[s]);
    return (
      `<div class="cards stat-cards gm-cards">` +
      [
        ["🏟️", seen.length, "grounds visited"],
        ["🎯", `${done}<small>/${DB.grounds.length}</small>`, "92 Challenge grounds"],
        ["🌍", countries.size, "countries"],
        ["🧭", far ? Math.round(far[1]).toLocaleString() + "<small> mi</small>" : "–", far ? "furthest: " + gLink(far[0]) : "furthest ground"],
      ]
        .map(([i, b, s]) => `<div class="card"><span class="ico">${i}</span><div><div class="big">${b}</div><div class="sub">${s}</div></div></div>`)
        .join("") +
      `</div><div class="gm-bar"><div class="tabs gm-zones">${[
        ["uk", "UK & Ireland"],
        ["europe", "Europe"],
      ]
        .map(([k, l]) => `<button class="${k === mapZone ? "on" : ""}" data-gmz="${k}">${l}</button>`)
        .join("")}</div><div class="gm-legend">${MAPBAND.map(([, c, l]) => `<span><i style="background:${c}"></i>${l}</span>`).join("")}<span><i class="ring"></i>92 ground not yet visited</span></div></div>` +
      `<div class="gm-wrap" id="gmWrap"><div class="gm-load">Loading map…</div></div>` +
      `<h3 class="sec">Still to visit for the 92 (${todo.length})</h3>` +
      [...new Set(todo.map((g) => g.league))]
        .map(
          (lg) =>
            `<div class="gm-todo"><b>${E(lg)}</b>${todo
              .filter((g) => g.league === lg)
              .map((g) => `<span class="gm-chip" data-gmfocus="${EA(g.stadium)}">${crest(g.club)}${E(g.club)} <span class="sub">${E(g.stadium)}</span></span>`)
              .join("")}</div>`,
        )
        .join("") +
      (unplaced.length ? `<p class="sub">Not on the map yet (no position in data/grounds-geo.json): ${unplaced.map(E).join(", ")}</p>` : "")
    );
    function distMiles(a, b) {
      let r = Math.PI / 180,
        x = Math.sin(((b[0] - a[0]) * r) / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(((b[1] - a[1]) * r) / 2) ** 2;
      return 3958.8 * 2 * Math.asin(Math.sqrt(x));
    }
  }
  function drawMap() {
    let wrap = $("gmWrap");
    if (!wrap) return;
    if (!MAPSHAPES) {
      fetch("assets/map/shapes.json")
        .then((r) => r.json())
        .then((s) => ((MAPSHAPES = s), drawMap()))
        .catch(() => (wrap.innerHTML = '<p class="sub">The map outline could not be loaded.</p>'));
      return;
    }
    let V = MAPSHAPES[mapZone],
      geo = GEO || {},
      merc = (lat) => (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)),
      k = V.w / (V.lon[1] - V.lon[0]),
      y0 = merc(V.lat[1]),
      P = ([lat, lon]) => [(lon - V.lon[0]) * k, (y0 - merc(lat)) * k],
      inView = ([x, y]) => x >= -5 && y >= -5 && x <= V.w + 5 && y <= V.h + 5,
      visits = {};
    DB.matches.forEach((m) => {
      let v = (visits[m.stadium] ||= { n: 0, ms: [] });
      v.n++;
      v.ms.push(m);
    });
    let g92 = Object.fromEntries(DB.grounds.map((g) => [g.stadium, g])),
      scale = mapZone === "uk" ? 1 : 0.8,
      dots = [],
      rings = [];
    for (let st of new Set([...Object.keys(visits), ...Object.keys(g92)])) {
      if (!geo[st]) continue;
      let p = P(geo[st]);
      if (!inView(p)) continue;
      let v = visits[st];
      if (v) dots.push({ st, p, n: v.n, ms: v.ms.sort((a, b) => a.iso.localeCompare(b.iso)) });
      else rings.push({ st, p, g: g92[st] });
    }
    dots.sort((a, b) => b.n - a.n);
    let off = mapZone === "europe" ? Object.keys(visits).filter((st) => geo[st] && !inView(P(geo[st]))) : [];
    let band = (n) => [...MAPBAND].reverse().find((b) => n >= b[0]),
      tip = (d) =>
        d.n
          ? `${d.st}\n${d.n} visit${d.n === 1 ? "" : "s"} · first ${d.ms[0].date}${d.n > 1 ? " · last " + d.ms[d.n - 1].date : ""}`
          : `${d.st} (${d.g.club})\nNot visited yet`;
    wrap.innerHTML =
      `<svg class="gm-svg" viewBox="0 0 ${V.w} ${V.h}" role="img" aria-label="Map of grounds visited">` +
      `<rect width="${V.w}" height="${V.h}" class="gm-sea"/>` +
      V.shapes.map((s) => `<path d="${s.d}" class="gm-land${/United Kingdom|Ireland/.test(s.n) && mapZone === "europe" ? " uk" : ""}"><title>${E(s.n)}</title></path>`).join("") +
      rings
        .map((d) => `<g class="gm-pt todo" data-groundlink="${EA(d.st)}" data-st="${EA(d.st)}" data-tip="${EA(tip(d))}"><circle cx="${d.p[0].toFixed(1)}" cy="${d.p[1].toFixed(1)}" r="${(5.5 * scale).toFixed(1)}"/></g>`)
        .join("") +
      dots
        .map((d) => {
          let r = (5.5 + Math.min(11, 2 * Math.sqrt(d.n - 1))) * scale;
          return `<g class="gm-pt" data-groundlink="${EA(d.st)}" data-st="${EA(d.st)}" data-tip="${EA(tip(d))}"><circle cx="${d.p[0].toFixed(1)}" cy="${d.p[1].toFixed(1)}" r="${r.toFixed(1)}" fill="${band(d.n)[1]}"/></g>`;
        })
        .join("") +
      `</svg><div class="gm-tip" id="gmTip"></div>` +
      (off.length ? `<p class="sub gm-note">Off the edge of this view: ${off.map(E).join(", ")}.</p>` : "");
    let t = $("gmTip"),
      svg = wrap.querySelector("svg");
    svg.onmousemove = (e) => {
      let g = e.target.closest(".gm-pt");
      if (!g) return (t.style.display = "none");
      let b = wrap.getBoundingClientRect();
      t.textContent = g.dataset.tip;
      t.style.display = "block";
      t.style.left = Math.min(e.clientX - b.left + 14, b.width - 240) + "px";
      t.style.top = e.clientY - b.top + 14 + "px";
    };
    svg.onmouseleave = () => (t.style.display = "none");
  }
  // ---- Upcoming away fixtures and historic grounds (Teams & Grounds tab)
  const MONTHS = {
    Jan: 0,
    Feb: 1,
    Mar: 2,
    Apr: 3,
    May: 4,
    Jun: 5,
    Jul: 6,
    Aug: 7,
    Sep: 8,
    Oct: 9,
    Nov: 10,
    Dec: 11,
  };
  function parseDay(t) {
    let [d, m, y] = String(t).split(" ");
    return new Date(+y, MONTHS[m], +d);
  }
  function isoOf(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  function dateBlock(d) {
    return `<div class="fx-date"><span class="fx-wd">${d.toLocaleDateString("en-GB", { weekday: "short" })}</span><span class="fx-day">${d.getDate()}</span><span class="fx-mon">${d.toLocaleDateString("en-GB", { month: "short", year: "numeric" })}</span></div>`;
  }
  function wdlChip(m) {
    return `<span class="chip ${m.wdl || ""}">${m.wdl || "–"}</span>`;
  }
  function upcomingView() {
    let now = new Date(),
      today = new Date(now.getFullYear(), now.getMonth(), now.getDate()),
      fx = FIXTURES.coventry || [],
      all = DB.upcoming.map((x) => {
        let d = parseDay(x.date),
          iso = isoOf(d),
          g = DB.grounds.find((g) => g.stadium === x.ground) || {},
          f = fx.find((f) => f.date === iso && f.away === "Coventry City") || {},
          played = DB.matches.find((m) => m.iso === iso && m.cov && m.opponent === x.opp),
          seenHere = DB.matches.filter((m) => m.stadium === x.ground),
          miles = seenHere.find((m) => +m.miles)?.miles,
          days = Math.round((d - today) / 864e5);
        return { ...x, d, iso, g, f, played, seenHere, miles, days };
      }),
      // Home cup ties from data/fixtures.json (the workbook's Away Fixtures sheet lists league away games only)
      HOME_GROUND = "Coventry Building Society Arena",
      cups = fx
        .filter((f) => f.home === "Coventry City" && f.away && f.competition && f.competition !== "Premier League")
        .map((f) => {
          let d = new Date(f.date + "T00:00:00"),
            ground = f.venue || HOME_GROUND,
            seenHere = DB.matches.filter((m) => m.stadium === ground);
          return {
            home: true,
            opp: f.away,
            ground,
            d,
            iso: f.date,
            g: DB.grounds.find((g) => g.stadium === ground) || {},
            f,
            played: DB.matches.find((m) => m.iso === f.date && m.cov && m.opponent === f.away),
            seenHere,
            visited: seenHere.length > 0,
            days: Math.round((d - today) / 864e5),
          };
        }),
      next = all
        .concat(cups)
        .filter((x) => x.days >= 0 && !x.played)
        .sort((a, b) => a.d - b.d),
      away = next.filter((x) => !x.home),
      newG = away.filter((x) => !x.visited),
      done = DB.grounds.filter((g) => g.visited).length,
      when = (n) =>
        n === 0 ? "Today" : n === 1 ? "Tomorrow" : n < 60 ? `In ${n} days` : `In ${Math.round(n / 7)} weeks`,
      card = (x) => {
        let info = [x.f.competition, x.f.ko && "KO " + x.f.ko].filter(Boolean).join(" · "),
          badge = x.home
            ? '<span class="tag home">Home</span>'
            : x.visited
              ? `<span class="tag">Been before · ${x.seenHere.length} visit${x.seenHere.length === 1 ? "" : "s"}</span>`
              : '<span class="tag new">★ New ground</span>';
        if (x.home)
          return `<details class="fx"><summary>${dateBlock(x.d)}<div class="fx-main"><div class="fx-opp">${crest("Coventry City", "lg")}Coventry City <span class="sub">v</span> ${crest(x.opp, "lg")}${E(x.opp)}</div><div>${gLink(x.ground)}${x.g.city ? `<span class="sub"> · ${E(x.g.city)}</span>` : ""}</div><div class="sub">${E(info || "Home")}</div></div><div class="fx-side"><div class="fx-count">${when(x.days)}</div>${badge}</div></summary><div class="detail">${oppHistory({ home: "Coventry City", away: x.opp }, x.ground)}</div></details>`;
        return `<details class="fx${x.visited ? "" : " fx-new"}"><summary>${dateBlock(x.d)}<div class="fx-main"><div class="fx-opp">${crest(x.opp, "lg")}${E(x.opp)} <span class="sub">v Coventry City</span></div><div>${gLink(x.ground)}${x.g.city ? `<span class="sub"> · ${E(x.g.city)}</span>` : ""}</div><div class="sub">${E(info || "Away")}${x.g.capacity ? ` · capacity ${Number(x.g.capacity).toLocaleString()}` : ""}${x.miles ? ` · ≈${Number(x.miles).toLocaleString()} miles round trip` : ""}</div></div><div class="fx-side"><div class="fx-count">${when(x.days)}</div>${badge}</div></summary><div class="detail">${oppHistory({ home: x.opp, away: "Coventry City" }, x.ground)}</div></details>`;
      };
    return (
      `<div class="cards fx-sum"><div class="card"><div class="big">${away.length}</div>Away games to come</div><div class="card"><div class="big">${newG.length}</div>New grounds among them</div><div class="card"><div class="big">${done}→${done + newG.length}</div>Grounds (of 92) if I go to all</div><div class="card"><div class="big">${next[0] ? E(when(next[0].days)) : "–"}</div>${next[0] ? "Next: " + E(next[0].opp) : "No games listed"}</div></div>` +
      `<h3 class="fx-h">Coming up</h3>${next.map(card).join("") || "<p>No upcoming fixtures listed.</p>"}` +
      `<p class="meta">Away fixtures from the workbook's Away Fixtures sheet, plus home cup ties from data/fixtures.json. Games already played drop off automatically. Click a game to see my record against that team.</p>`
    );
  }
  function historicView() {
    return `<div class="hist-grid">${DB.historic
      .map((x) => {
        let name = x.ground.replace(/\s*\((Demolished|Closed)\)/i, ""),
          [club, state] = String(x.status)
            .split("•")
            .map((t) => t.trim()),
          ms = DB.matches.filter((m) => m.stadium === x.ground).sort((a, b) => a.iso.localeCompare(b.iso)),
          cov = ms.filter((m) => m.cov),
          w = cov.filter((m) => m.wdl === "W").length,
          d = cov.filter((m) => m.wdl === "D").length,
          l = cov.filter((m) => m.wdl === "L").length,
          yrs = ms.length ? [ms[0].iso.slice(0, 4), ms.at(-1).iso.slice(0, 4)] : [],
          span = yrs.length ? (yrs[0] === yrs[1] ? yrs[0] : yrs.join("–")) : "";
        return `<div class="hg"><div class="hg-head"><div><h3>${gLink(x.ground, name)}</h3><div class="sub">${E(club || "")}</div></div><span class="tag gone">${E(state || "Demolished")}</span></div><div class="hg-stats"><div><b>${ms.length || E(x.visits)}</b><span>game${ms.length === 1 ? "" : "s"} seen</span></div><div><b>${E(span || "–")}</b><span>${yrs[0] === yrs[1] ? "year" : "years"}</span></div>${cov.length ? `<div><b>W${w} D${d} L${l}</b><span>Coventry record</span></div>` : ""}</div>${ms.map((m) => `<p class="hist ${m.wdl || ""}">${wdlChip(m)}<a href="#${m.id}">${E(m.date)} · ${E(m.home)} ${m.hs}–${m.as} ${E(m.away)}</a> <span class="sub">${E(compLabel(m))}</span></p>`).join("")}</div>`;
      })
      .join(
        "",
      )}</div><p class="meta">Grounds I've been to that no longer host league football. From the workbook's Historic Grounds sheet.</p>`;
  }
  // ---- Clubs and Grounds (Teams & Grounds tab)
  const LEAGUES = ["Premier League", "Championship", "League One", "League Two"];
  function gfilter(key) {
    return `<div class="filters" data-gf="${key}"><button class="on" data-f="all">All</button><button data-f="todo">Still to do</button><button data-f="done">Done</button></div>`;
  }
  function pill(ok, label, title) {
    return `<span class="pill ${ok ? "ok" : "no"}" title="${title}${ok ? " ✓" : " – not yet"}">${ok ? "✓" : "✕"} ${label}</span>`;
  }
  function clubsView() {
    return (
      gfilter("clubs") +
      LEAGUES.map((l) => {
        let cs = DB.clubrows.filter((c) => c.league === l),
          full = cs.filter((c) => c.club === "Coventry City" || (c.h && c.a)).length;
        return `<section class="lg"><div class="lg-head"><h3>${l}</h3><span class="sub">${full}/${cs.length} seen home & away</span></div><div class="tiles">${cs
          .map((c) => {
            let me = c.club === "Coventry City",
              all = me || (c.h && c.a && c.g),
              g = DB.grounds.find((g) => g.club === c.club) || {};
            return `<details class="tile ${all ? "done" : "todo"}${me ? " me" : ""}"><summary><div class="tile-name">${crest(c.club)}${E(c.club)}</div><div class="sub">${gLink(g.stadium || "")}</div><div class="pills">${me ? '<span class="pill ok">My club</span>' : pill(c.h, "Home", "Seen them at Coventry") + pill(c.a, "Away", "Seen Coventry away at theirs") + pill(c.g, "Ground", "Been to their ground")}</div></summary><div class="detail">${me ? `<p>${DB.matches.filter((m) => m.cov).length} Coventry games seen in all.</p>` : oppHistory({ home: c.club, away: "Coventry City" }, g.stadium)}</div></details>`;
          })
          .join("")}</div></section>`;
      }).join("") +
      "<p class=\"meta\">Home = I've seen them play at Coventry. Away = I've seen Coventry play at their ground. Ground = I've been to their ground for any game. Neutral venues such as Wembley don't count. Click a club for my record against them.</p>"
    );
  }
  function groundsView() {
    return (
      gfilter("grounds") +
      LEAGUES.map((l) => {
        let gs = DB.grounds.filter((g) => g.league === l),
          n = gs.filter((g) => g.visited).length;
        return `<section class="lg"><div class="lg-head"><h3>${l}</h3><span class="sub">${n}/${gs.length} grounds visited</span><div class="pg-bar mini"><div class="blue" style="width:${(100 * n) / gs.length}%"></div></div></div><div class="tiles">${gs
          .map((g) => {
            let ms = DB.matches
                .filter((m) => m.stadium === g.stadium)
                .sort((a, b) => b.iso.localeCompare(a.iso)),
              nextUp = DB.upcoming.find(
                (x) => x.ground === g.stadium && parseDay(x.date) >= new Date().setHours(0, 0, 0, 0),
              );
            return `<details class="tile ${g.visited ? "done" : "todo"}"><summary><div class="tile-name">${E(g.stadium)}</div><div class="sub">${E(g.club)} · ${E(g.city)} · ${Number(g.capacity).toLocaleString()}</div><div class="pills">${g.visited ? `<span class="pill ok">✓ ${g.visits} visit${g.visits === 1 ? "" : "s"}</span>${g.first ? `<span class="sub">first ${E(g.first)}</span>` : ""}` : '<span class="pill no">Not visited yet</span>'}${nextUp ? `<span class="tag new">Going ${E(nextUp.date)}</span>` : ""}</div></summary><div class="detail"><p>${gLink(g.stadium, "Open the ground page →")}</p>${ms.length ? `<h4>Games I've seen at ${E(g.stadium)}</h4>${ms.map((m) => `<p class="hist ${m.cov ? m.wdl || "" : ""}">${m.cov ? wdlChip(m) : ""}<a href="#${m.id}">${E(m.date)} · ${E(m.home)} ${m.hs}–${m.as} ${E(m.away)}</a> <span class="sub">${E(compLabel(m))}</span></p>`).join("")}` : "<p>No games logged here yet.</p>"}</div></details>`;
          })
          .join("")}</div></section>`;
      }).join("") +
      '<p class="meta">Click a ground for the games I\'ve seen there.</p>'
    );
  }
  $("grounds").addEventListener("click", (e) => {
    let b = e.target.closest("[data-gf] button");
    if (!b) return;
    let f = b.dataset.f;
    b.parentNode.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    $("gb")
      .querySelectorAll(".tile")
      .forEach((t) => (t.style.display = f === "all" || t.classList.contains(f) ? "" : "none"));
  });
  function gview(v) {
    if (v === "clubs") $("gb").innerHTML = clubsView();
    else if (v === "grounds") $("gb").innerHTML = groundsView();
    else if (v === "historic") $("gb").innerHTML = historicView();
    else if (v === "map") ($("gb").innerHTML = mapView()), drawMap();
    else $("gb").innerHTML = upcomingView();
    sort($("gb"));
  }
  $("grounds").onclick = (e) => {
    let z = e.target.closest("[data-gmz]");
    if (z) return (mapZone = z.dataset.gmz), z.parentNode.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === z)), drawMap();
    let f = e.target.closest("[data-gmfocus]");
    if (f) {
      let show = () => {
        let pt = $("gmWrap").querySelector(`.gm-pt[data-st="${CSS.escape(f.dataset.gmfocus)}"]`);
        if (!pt) return;
        $("gmWrap").querySelectorAll(".gm-pt.focus").forEach((x) => x.classList.remove("focus"));
        pt.classList.add("focus");
        pt.parentNode.appendChild(pt);
        $("gmWrap").scrollIntoView({ behavior: "smooth", block: "center" });
      };
      if (mapZone !== "uk") (mapZone = "uk"), $("gb").querySelectorAll("[data-gmz]").forEach((x) => x.classList.toggle("on", x.dataset.gmz === "uk")), drawMap();
      return show();
    }
    let b = e.target.closest("[data-g]");
    if (b) go({ v: "grounds", s: b.dataset.g });
  };
  onFirstOpen("grounds", () => {
    $("grounds").innerHTML =
      `<h2>Teams & Grounds</h2>${groundProgress()}<div class="tabs"><button class="on" data-g="clubs">Clubs</button><button data-g="grounds">Grounds</button><button data-g="historic">Historic</button><button data-g="upcoming">Upcoming</button><button data-g="map">🗺️ Map</button></div><div id="gb"></div>`;
    gview("clubs");
  });
  // ---- All Players tab
  function played(p) {
    return (
      p.cov.filter((x) => x.role !== "Unused substitute").length +
      p.opp.filter((x) => !String(x.role).includes("Unused")).length
    );
  }
  const CARDS = {};
  for (let m of DB.matches)
    for (let e of m.events || []) {
      if (!/🟨|🟥/.test(e.icon) || e.staff) continue;
      let c = (CARDS[e.player] ||= { y: 0, r: 0 });
      if (e.icon.includes("🟥")) c.r++;
      else c.y++;
    }
  const PSTAT = Object.fromEntries(
    DB.players.map((p) => {
      let apps = [...p.cov.map((x) => ({ ...x, team: "Coventry City" })), ...p.opp].map((x) => ({
          ...x,
          m: MID[x.id],
        })),
        on = apps.filter((x) => !/unused|unconfirmed|unverified/i.test(x.role)),
        isos = apps
          .map((x) => x.m?.iso || "")
          .filter(Boolean)
          .sort(),
        teams = [...new Set(apps.map((x) => x.team))],
        c = CARDS[p.name] || { y: 0, r: 0 };
      return [
        p.name,
        {
          apps,
          games: on.length,
          starts: on.filter((x) => x.role === "Starter").length,
          subs: on.filter((x) => /used sub/i.test(x.role)).length,
          bench: apps.length - on.length,
          teams,
          first: isos[0] || "",
          last: isos.at(-1) || "",
          y: c.y,
          r: c.r,
        },
      ];
    }),
  );
  // Any Coventry side (first team, U21, U23, U18, Women...) counts as Coventry.
  const isCov = (t) => /^Coventry City\b/.test(t || "");
  const forCov = (p) => p.cov.length > 0 || p.opp.some((x) => isCov(x.team));
  const vsCov = (p) => p.opp.some((x) => !isCov(x.team) && isCov(x.opp));
  let pf = "all",
    pshow = 100,
    pdir = 1;
  const nice = (iso) =>
    iso
      ? new Date(iso + "T12:00").toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : "";
  function playersShell() {
    let cov = DB.players.filter(forCov).length,
      top = [...DB.players].sort((a, b) => played(b) - played(a))[0],
      sc = [...DB.players].sort((a, b) => b.goals.length - a.goals.length)[0],
      allTeams = [...new Set(DB.players.flatMap((p) => PSTAT[p.name].teams))].sort();
    return `<h2>All Players Seen</h2><div class="cards"><div class="card"><div class="big">${DB.players.length.toLocaleString()}</div>Players seen</div><div class="card"><div class="big">${cov}</div>Coventry players</div><div class="card"><div class="big">${(DB.players.length - cov).toLocaleString()}</div>Opposition only</div><div class="card"><div class="big">${played(top)}</div>Most watched: <span class="link" data-player="${EA(top.name)}">${E(top.name)}</span></div><div class="card"><div class="big">${sc.goals.length}</div>Top scorer: <span class="link" data-player="${EA(sc.name)}">${E(sc.name)}</span></div></div><div class="filters"><button class="on" data-pf="all">All</button><button data-pf="cov">Coventry</button><button data-pf="opp">Opposition</button><button data-pf="both">Played for &amp; against</button><button data-pf="goals">Scored</button><button data-pf="cards">Booked or sent off</button><button data-pf="gone">In Memoriam</button></div><div class="tools"><input id="pq" placeholder="Search player"><select id="pteam"><option value="">All teams</option>${allTeams.map((t) => `<option>${E(t)}</option>`).join("")}</select><select id="ppos" aria-label="Position"><option value="">Any position</option>${["Goalkeepers", "Defenders", "Midfielders", "Forwards"].map((g) => `<option value="${g}">Coventry ${g.toLowerCase()}</option>`).join("")}</select><select id="psort"><option value="games">Most games</option><option value="starts">Most starts</option><option value="goals">Most goals</option><option value="recent">Most recently seen</option><option value="first">First seen</option><option value="cards">Most cards</option><option value="az">A–Z</option><option value="teams">Teams A–Z</option></select><span id="pn" class="sub"></span></div><div id="pt"></div><div id="pmore"></div>`;
  }
  function players() {
    let q = $("pq").value.toLowerCase(),
      team = $("pteam").value,
      pos = $("ppos").value,
      so = $("psort").value,
      S = (p) => PSTAT[p.name],
      key = {
        games: (a, b) => S(b).games - S(a).games,
        starts: (a, b) => S(b).starts - S(a).starts,
        goals: (a, b) => b.goals.length - a.goals.length,
        recent: (a, b) => S(b).last.localeCompare(S(a).last),
        first: (a, b) => S(a).first.localeCompare(S(b).first),
        cards: (a, b) => S(b).y + 2 * S(b).r - (S(a).y + 2 * S(a).r),
        az: (a, b) => a.name.localeCompare(b.name),
        teams: (a, b) => !S(a).teams.length - !S(b).teams.length || S(a).teams.join(", ").localeCompare(S(b).teams.join(", ")),
      }[so],
      a = DB.players
        .filter(
          (p) =>
            (!q || p.name.toLowerCase().includes(q)) &&
            (!team || S(p).teams.includes(team)) &&
            (!pos || posCodes(p.name).some((c) => POS_NAMES[c][1] === pos)) &&
            (pf === "all" ||
              (pf === "cov" && forCov(p)) ||
              (pf === "opp" && p.opp.some((x) => !isCov(x.team))) ||
              (pf === "both" && forCov(p) && vsCov(p)) ||
              (pf === "goals" && p.goals.length) ||
              (pf === "cards" && S(p).y + S(p).r) ||
              (pf === "gone" && p.name.includes("†"))),
        )
        .sort((x, y) => pdir * key(x, y) || x.name.localeCompare(y.name));
    $("pn").textContent = `${a.length.toLocaleString()} player${a.length === 1 ? "" : "s"}`;
    // Click a column heading to sort the whole list by it; click again to reverse
    $("pt").innerHTML = T(
      [
        ["Player", "az"],
        ["Teams", "teams"],
        ["Games", "games"],
        ["Starts", "starts"],
        ["Goals", "goals"],
        ["Cards", "cards"],
        ["Last seen", "recent"],
      ].map(([h, k]) => `<span class="psh${k === so ? " on" : ""}" data-ps="${k}" title="Sort by ${h.toLowerCase()}">${h}${k === so ? (pdir > 0 ? " ▼" : " ▲") : ""}</span>`),
      a.slice(0, pshow).map((p) => {
        let s = S(p);
        return `<tr data-p="${EA(p.name)}" class="prow"><td><b>${E(p.name)}</b>${posText(p.name) ? `<div class="sub">${posText(p.name)}</div>` : ""}</td><td class="sub">${s.teams.map(E).join(", ")}</td><td>${s.games}</td><td>${s.starts}</td><td>${p.goals.length ? "⚽ " + p.goals.length : ""}</td><td>${s.y ? "🟨" + (s.y > 1 ? s.y : "") : ""}${s.r ? " 🟥" + (s.r > 1 ? s.r : "") : ""}</td><td class="sub">${E(nice(s.last))}</td></tr>`;
      }),
    );
    $("pmore").innerHTML =
      a.length > pshow
        ? `<button class="more" id="pmorebtn">Show more (${(a.length - pshow).toLocaleString()} left)</button>`
        : "";
  }
  const preset = () => ((pshow = 100), players());
  onFirstOpen("players", () => {
    $("players").innerHTML = playersShell();
    $("pq").oninput = preset;
    $("pteam").onchange = preset;
    $("ppos").onchange = preset;
    $("psort").onchange = () => ((pdir = 1), preset());
    players();
  });
  $("players").onclick = (e) => {
    if (e.target.id === "pmorebtn") return ((pshow += 200), players());
    let th = e.target.closest("#pt th");
    if (th) {
      let k = th.querySelector("[data-ps]")?.dataset.ps;
      if (!k) return;
      pdir = k === $("psort").value ? -pdir : 1;
      $("psort").value = k;
      return preset();
    }
    let f = e.target.closest("[data-pf]");
    if (f) {
      pf = f.dataset.pf;
      $("players")
        .querySelectorAll("[data-pf]")
        .forEach((x) => x.classList.toggle("on", x === f));
      return preset();
    }
    let r = e.target.closest("tr");
    if (r?.dataset.p) {
      $("pt")
        .querySelectorAll("tr.sel")
        .forEach((x) => x.classList.remove("sel"));
      r.classList.add("sel");
      go({ v: "player", a: r.dataset.p });
    }
  };
  // ---- Player page: a full page for one player, opened from any player name
  function playerPage(n) {
    let p = DB.players.find((x) => x.name === n);
    if (!p) return;
    let s = PSTAT[n],
      on = (x) => !/unused|unconfirmed|unverified/i.test(x.role),
      res = (x) => {
        let m = x.m;
        if (!m || m.hs === "" || m.hs == null) return "";
        let f = m.home === x.team ? +m.hs : m.away === x.team ? +m.as : null,
          a = m.home === x.team ? +m.as : +m.hs;
        return f == null ? "" : f > a ? "W" : f < a ? "L" : "D";
      },
      played = s.apps.filter(on).sort((a, b) => (a.m?.iso || "").localeCompare(b.m?.iso || "")),
      all = [...s.apps].sort((a, b) => (b.m?.iso || "").localeCompare(a.m?.iso || "")),
      rec = { W: 0, D: 0, L: 0 },
      gByMatch = {},
      teams = {};
    played.forEach((x) => {
      let r = res(x);
      if (r) rec[r]++;
    });
    [...s.apps]
      .sort((a, b) => (a.m?.iso || "").localeCompare(b.m?.iso || ""))
      .forEach((x) => {
        let t = (teams[x.team] ||= { g: 0, bench: 0, goals: 0, first: x.m?.iso, last: x.m?.iso });
        on(x) ? t.g++ : t.bench++;
        t.last = x.m?.iso;
      });
    p.goals.forEach((g) => {
      gByMatch[g.id] = (gByMatch[g.id] || 0) + 1;
      if (teams[g.team]) teams[g.team].goals++;
    });
    let gone = n.includes("†"),
      cov = forCov(p),
      decided = rec.W + rec.D + rec.L,
      minsCov = p.cov.filter(on).reduce((a, x) => a + (+x.minutes || 0), 0),
      tm = Object.entries(teams).sort((a, b) => b[1].g - a[1].g),
      yr = (iso) => (iso ? iso.slice(0, 4) : ""),
      row = (x) => {
        let m = x.m || {},
          r = res(x),
          gl = gByMatch[x.id] || 0,
          used = on(x);
        return `<a class="pm-row ${used ? r : "bench"}" href="#${x.id}"><span class="pm-date">${E(nice(m.iso))}${pcam(m)}<span class="sub">${E(m.competition || "")}</span></span><span class="pm-t mh">${E(m.home || x.team)}${crest(m.home || x.team)}</span><span class="pm-score">${m.home ? `${m.hs}–${m.as}` : "v"}</span><span class="pm-t">${crest(m.away || x.opp)}${E(m.away || x.opp)}</span><span class="pm-role">${gl ? `<span class="pm-goal">${"⚽".repeat(Math.min(gl, 4))}</span>` : ""}<span class="tag ${used ? "" : "gone"}">${E(x.role)}</span>${used && r ? `<span class="chip ${r}">${r}</span>` : ""}</span></a>`;
      };
    tab("player");
    markTab("players");
    $("player").innerHTML =
      `<div class="pp-hero${cov ? " cov" : ""}">${avatar(n, cov)}<div class="pp-id"><h2>${E(n)}</h2><div class="pp-teams">${tm.map(([t]) => `<span class="pp-team">${crest(t)}${E(t)}</span>`).join("")}</div>${posText(n) ? `<div class="sub">${posText(n)}</div>` : ""}<div class="sub">First seen ${E(nice(s.first))} · last seen ${E(nice(s.last))}${gone ? " · In Memoriam" : ""}</div>${samePerson(n) ? `<div class="sub"><span class="link" data-manager="${EA(n)}">See the ${MANAGERS[n].length === 1 ? "game" : `${MANAGERS[n].length} games`} I saw them manage</span></div>` : ""}</div></div>` +
      statCards([
        [
          s.games,
          "Games seen",
          "👀",
          `${s.starts} start${s.starts === 1 ? "" : "s"} · ${s.subs} off the bench`,
        ],
        [
          p.goals.length,
          "Goals seen",
          "⚽",
          p.goals.length
            ? `in ${Object.keys(gByMatch).length} game${Object.keys(gByMatch).length === 1 ? "" : "s"}`
            : "none yet",
        ],
        [
          decided ? `W${rec.W} D${rec.D} L${rec.L}` : "–",
          "Their team's results",
          "📊",
          decided ? `${Math.round((100 * rec.W) / decided)}% won when playing` : "",
        ],
        [
          s.y + s.r,
          "Cards seen",
          "🟨",
          s.y + s.r ? `${s.y} yellow${s.r ? ` · ${s.r} red` : ""}` : "never booked in front of me",
        ],
        minsCov
          ? [
              minsCov.toLocaleString(),
              "Minutes for Coventry",
              "⏱️",
              `about ${Math.round(minsCov / Math.max(1, p.cov.filter(on).length))} a game`,
            ]
          : [
              `${yr(s.first)}${yr(s.last) !== yr(s.first) ? "–" + yr(s.last) : ""}`,
              "Years seen",
              "📅",
              `${s.bench ? s.bench + " unused on the bench" : ""}`,
            ],
      ]) +
      (played.length
        ? `<div class="form-wrap"><b>Results when playing</b><div class="form">${played
            .map((x) => {
              let r = res(x) || "D";
              return `<a class="fchip ${r}" href="#${x.id}" title="${EA(x.date)} · ${E(x.m?.home)} ${x.m?.hs}–${x.m?.as} ${E(x.m?.away)}">${gByMatch[x.id] ? "⚽" : r}</a>`;
            })
            .join("")}</div><span class="sub">oldest → newest · ⚽ = scored</span></div>`
        : "") +
      `<div class="pp-cols"><div>` +
      (p.goals.length
        ? `<h3 class="sec">Goals I've seen</h3><div class="pp-goals">${[...p.goals]
            .sort((a, b) => (MID[b.id]?.iso || "").localeCompare(MID[a.id]?.iso || ""))
            .map((g) => {
              let m = MID[g.id] || {};
              return `<a class="pp-goal" href="#${g.id}"><span class="pp-min">${E(g.min)}′</span>${crest(g.opp)}<span><b>v ${E(g.opp)}</b><span class="sub">${E(nice(m.iso))} · ${E(m.competition || "")} · ${m.home ? `${E(m.home)} ${m.hs}–${m.as} ${E(m.away)}` : ""}</span></span></a>`;
            })
            .join("")}</div>`
        : "") +
      `<h3 class="sec">Every game (${all.length})</h3><div class="pm-list">${all.map(row).join("")}</div></div>` +
      `<aside><h3 class="sec">Teams</h3>${tm.map(([t, x]) => `<div class="pp-tcard">${crest(t, "lg")}<div><b>${E(t)}</b><div class="sub">${x.g} game${x.g === 1 ? "" : "s"}${x.bench ? ` · ${x.bench} on the bench` : ""}${x.goals ? ` · ${x.goals} goal${x.goals === 1 ? "" : "s"}` : ""} · ${yr(x.first)}${yr(x.last) !== yr(x.first) ? "–" + yr(x.last) : ""}</div></div></div>`).join("")}</aside></div>`;
    decorate($("player"));
    window.scrollTo(0, 0);
  }
  // ---- Manager page: the games I saw one manager in charge of, opened from the line-ups on a match page
  function managerPage(n) {
    let gs = MANAGERS[n];
    if (!gs) return;
    let rec = { W: 0, D: 0, L: 0 },
      teams = {},
      f = 0,
      a = 0;
    gs.forEach((x) => {
      rec[x.r]++;
      f += x.f;
      a += x.a;
      let t = (teams[x.team] ||= { n: 0, W: 0, D: 0, L: 0, first: x.m.iso, last: "" });
      t.n++;
      t[x.r]++;
      t.last = x.m.iso;
    });
    let tm = Object.entries(teams).sort((x, y) => y[1].n - x[1].n),
      cov = gs.some((x) => isCov(x.team)),
      vCov = gs.filter((x) => isCov(x.opp)),
      vRec = (r) => vCov.filter((x) => x.r === r).length,
      yr = (iso) => iso.slice(0, 4),
      years = (x, y) => yr(x) + (yr(y) !== yr(x) ? "–" + yr(y) : ""),
      first = gs[0].m.iso,
      last = gs.at(-1).m.iso,
      games = (k) => `${k} game${k === 1 ? "" : "s"}`,
      row = (x) =>
        `<a class="pm-row ${x.r}" href="#${x.m.id}"><span class="pm-date">${E(nice(x.m.iso))}${pcam(x.m)}<span class="sub">${E(compLabel(x.m))}</span></span><span class="pm-t mh">${E(x.m.home)}${crest(x.m.home)}</span><span class="pm-score">${x.m.hs}–${x.m.as}</span><span class="pm-t">${crest(x.m.away)}${E(x.m.away)}</span><span class="pm-role">${tm.length > 1 ? `<span class="tag">${E(x.team)}</span>` : ""}<span class="chip ${x.r}">${x.r}</span></span></a>`;
    tab("manager");
    $("manager").innerHTML =
      `<div class="pp-hero${cov ? " cov" : ""}">${avatar(n, cov)}<div class="pp-id"><h2>${E(n)}</h2><div class="pp-teams">${tm.map(([t]) => `<span class="pp-team">${crest(t)}${E(t)}</span>`).join("")}</div><div class="sub">Manager · ${first === last ? `seen ${E(nice(first))}` : `first seen ${E(nice(first))} · last seen ${E(nice(last))}`}${n.includes("†") ? " · In Memoriam" : ""}</div>${samePerson(n) ? `<div class="sub"><span class="link" data-player="${EA(n)}">I also saw them as a player</span></div>` : ""}</div></div>` +
      statCards([
        [gs.length, "Games seen in charge", "👔", `with ${tm.length} team${tm.length === 1 ? "" : "s"}`],
        [`W${rec.W} D${rec.D} L${rec.L}`, "Their team's results", "📊", `${Math.round((100 * rec.W) / gs.length)}% won`],
        [`${f}–${a}`, "Goals for and against", "⚽", `${(f / gs.length).toFixed(1)} scored a game`],
        vCov.length
          ? [`W${vRec("W")} D${vRec("D")} L${vRec("L")}`, "Against Coventry", "🆚", games(vCov.length)]
          : [years(first, last), "Years seen", "📅", ""],
      ]) +
      `<div class="form-wrap"><b>Results in charge</b><div class="form">${gs.map((x) => `<a class="fchip ${x.r}" href="#${x.m.id}" title="${EA(x.m.date)} · ${EA(x.m.home)} ${x.m.hs}–${x.m.as} ${EA(x.m.away)}">${x.r}</a>`).join("")}</div><span class="sub">oldest → newest</span></div>` +
      `<div class="pp-cols"><div><h3 class="sec">Every game (${gs.length})</h3><div class="pm-list">${[...gs].reverse().map(row).join("")}</div></div>` +
      `<aside><h3 class="sec">Teams</h3>${tm.map(([t, x]) => `<div class="pp-tcard">${crest(t, "lg")}<div><b>${E(t)}</b><div class="sub">${games(x.n)} · W${x.W} D${x.D} L${x.L} · ${years(x.first, x.last)}</div></div></div>`).join("")}</aside></div>`;
    decorate($("manager"));
    window.scrollTo(0, 0);
  }
  // ---- Referee page: the games I saw one referee take charge of, opened from a match page or the Referees tabs
  function refereePage(n) {
    let gs = REFEREES[n];
    if (!gs) return;
    let t = refereeSum(gs),
      first = gs[0].m.iso,
      last = gs.at(-1).m.iso,
      years = first.slice(0, 4) + (last.slice(0, 4) !== first.slice(0, 4) ? "–" + last.slice(0, 4) : ""),
      games = (k) => `${k} game${k === 1 ? "" : "s"}`,
      cards = (y, r) => `🟨 ${y}${r ? ` 🟥 ${r}` : ""}`,
      comps = [...new Set(gs.map((x) => cKey(x.m)))].map((k) => [k, gs.filter((x) => cKey(x.m) === k)]).sort((a, b) => b[1].length - a[1].length),
      row = (x) =>
        `<a class="pm-row ${x.r}" href="#${x.m.id}"><span class="pm-date">${E(nice(x.m.iso))}${pcam(x.m)}<span class="sub">${E(compLabel(x.m))}</span></span><span class="pm-t mh">${E(x.m.home)}${crest(x.m.home)}</span><span class="pm-score">${x.m.hs}–${x.m.as}</span><span class="pm-t">${crest(x.m.away)}${E(x.m.away)}</span><span class="pm-role"><span class="tag">${x.y || x.red ? cards(x.y, x.red) : "No cards"}</span>${x.r ? `<span class="chip ${x.r}">${x.r}</span>` : ""}</span></a>`;
    tab("referee");
    $("referee").innerHTML =
      `<div class="pp-hero">${avatar(n)}<div class="pp-id"><h2>${E(n)}</h2><div class="sub">Referee · ${first === last ? `seen ${E(nice(first))}` : `first seen ${E(nice(first))} · last seen ${E(nice(last))}`}${n.includes("†") ? " · In Memoriam" : ""}</div></div></div>` +
      statCards([
        [gs.length, "Games seen in charge", "⚖️", years],
        t.g
          ? [`W${t.w} D${t.d} L${t.l}`, "Coventry's results", "📊", `${pct(t.w, t.g)} won from ${games(t.g)}`]
          : ["–", "Coventry's results", "📊", "never seen with Coventry"],
        [cards(t.y, t.red), "Cards shown", "🗂️", `${t.perGame.toFixed(1)} a game`],
        ...(t.g ? [[cards(t.covY, t.covRed), "Cards to Coventry", "🏠", `${cards(t.oppY, t.oppRed)} to their opponents`]] : []),
      ]) +
      (t.g
        ? `<div class="form-wrap"><b>Coventry's results</b><div class="form">${gs
            .filter((x) => x.r)
            .map((x) => `<a class="fchip ${x.r}" href="#${x.m.id}" title="${EA(x.m.date)} · ${EA(x.m.home)} ${x.m.hs}–${x.m.as} ${EA(x.m.away)}">${x.r}</a>`)
            .join("")}</div><span class="sub">oldest → newest</span></div>`
        : "") +
      `<div class="pp-cols"><div><h3 class="sec">Every game (${gs.length})</h3><div class="pm-list">${[...gs].reverse().map(row).join("")}</div></div>` +
      `<aside><h3 class="sec">Competitions</h3>${comps
        .map(([k, xs]) => {
          let c = refereeSum(xs);
          return `<div class="pp-tcard"><div><b>${compLink(xs[0].m, k)}</b><div class="sub">${games(xs.length)}${c.g ? ` · Coventry W${c.w} D${c.d} L${c.l}` : ""} · ${cards(c.y, c.red)}</div></div></div>`;
        })
        .join("")}</aside></div>`;
    decorate($("referee"));
    window.scrollTo(0, 0);
  }
  // ---- Youth tab
  function youthView() {
    let ids = new Set(youth.map((m) => m.id)),
      res = (m) => {
        let h = isCov(m.home),
          f = h ? +m.hs : +m.as,
          a = h ? +m.as : +m.hs;
        return { f, a, r: f > a ? "W" : f < a ? "L" : "D", side: h ? m.home : m.away };
      },
      t = { g: youth.length, w: 0, d: 0, l: 0, gf: 0, ga: 0 };
    youth.forEach((m) => {
      let x = res(m);
      t[x.r.toLowerCase()]++;
      t.gf += x.f;
      t.ga += x.a;
    });
    let on = (x) => !/unused|unconfirmed|unverified/i.test(x.role),
      yp = DB.players
        .map((p) => {
          let s = PSTAT[p.name],
            ya = s.apps.filter((x) => ids.has(x.id) && isCov(x.team) && on(x)),
            yg = p.goals.filter((g) => ids.has(g.id) && isCov(g.team)),
            senior = s.apps.filter((x) => !ids.has(x.id) && x.team === "Coventry City" && on(x)),
            sg = p.goals.filter((g) => !ids.has(g.id) && g.team === "Coventry City");
          return { p, s, ya, yg, senior, sg };
        })
        .filter((r) => (r.ya.length || r.yg.length) && !/not (yet )?identified|^unknown/i.test(r.p.name)),
      grads = yp
        .filter((r) => r.senior.length)
        .sort((a, b) => b.senior.length - a.senior.length || a.p.name.localeCompare(b.p.name)),
      oppLater = DB.players
        .map((p) => {
          let s = PSTAT[p.name],
            vs = s.apps.filter((x) => ids.has(x.id) && !isCov(x.team) && on(x)),
            later = s.apps.filter((x) => !ids.has(x.id) && on(x));
          return { p, vs, later };
        })
        .filter((r) => r.vs.length && r.later.length),
      nice = (iso) =>
        iso ? new Date(iso + "T12:00").toLocaleDateString("en-GB", { month: "short", year: "numeric" }) : "";
    return (
      `<h2>Youth Games</h2>` +
      statCards([
        [t.g, "Youth games seen", "🌱", "U21 and other Coventry youth sides"],
        [`${t.w}-${t.d}-${t.l}`, "Won-drawn-lost", "🏆", `${Math.round((100 * t.w) / t.g)}% won`],
        [`${t.gf}–${t.ga}`, "Goals for–against", "⚽", `${(t.gf / t.g).toFixed(1)} scored per game`],
        [yp.length, "Coventry youth players", "👕", "seen in youth games"],
        [grads.length, "Went on to the first team", "🎓", "and I've seen them there"],
      ]) +
      chart("Youth record", [wdlRow("All youth games", t)], { legend: wdlLegend() }) +
      `<h3 class="sec">Games</h3>` +
      youth
        .map((m) => {
          let x = res(m);
          return card({ ...m, wdl: x.r });
        })
        .join("") +
      (grads.length
        ? `<h3 class="sec">🎓 From the academy to the first team</h3><p class="meta">Coventry youth players I've seen who I've also seen play for the Coventry first team (any game, including friendlies).</p><div class="grad-grid">${grads
            .map((r) => {
              let yf = r.ya
                  .map((x) => x.m?.iso)
                  .filter(Boolean)
                  .sort()[0],
                sf = r.senior
                  .map((x) => x.m?.iso)
                  .filter(Boolean)
                  .sort()[0];
              return `<div class="grad">${avatar(r.p.name, true)}<div><div class="tile-name">${plink(r.p.name)}</div><div class="sub">Youth: ${r.ya.length} game${r.ya.length === 1 ? "" : "s"}${r.yg.length ? `, ${r.yg.length} goal${r.yg.length === 1 ? "" : "s"}` : ""} · first seen ${nice(yf)}</div><div class="sub">First team: <b>${r.senior.length}</b> game${r.senior.length === 1 ? "" : "s"}${r.sg.length ? `, <b>${r.sg.length}</b> goal${r.sg.length === 1 ? "" : "s"}` : ""} · first seen ${nice(sf)}</div></div></div>`;
            })
            .join("")}</div>`
        : "") +
      `<div class="lb-grid" style="margin-top:14px">` +
      board(
        "Most youth appearances seen",
        "👕",
        [...yp]
          .sort((a, b) => b.ya.length - a.ya.length || a.p.name.localeCompare(b.p.name))
          .map((r) => ({
            name: r.p.name,
            cov: true,
            v: r.ya.length,
            sub: r.senior.length ? "🎓 first team" : "",
          })),
        "games",
      ) +
      board(
        "Top youth scorers seen",
        "⚽",
        [...yp]
          .sort((a, b) => b.yg.length - a.yg.length || a.p.name.localeCompare(b.p.name))
          .map((r) => ({
            name: r.p.name,
            cov: true,
            v: r.yg.length,
            sub: r.senior.length ? "🎓 first team" : "",
          })),
        "goals",
      ) +
      `</div>` +
      (oppLater.length
        ? `<h3 class="sec">Youth opponents I've seen again</h3><p class="meta">Players who faced a Coventry youth side and who I've since seen in other games.</p><div class="grad-grid">${oppLater
            .map(
              (r) =>
                `<div class="grad">${avatar(r.p.name, false)}<div><div class="tile-name">${plink(r.p.name)}</div><div class="sub">v Coventry youth for ${E([...new Set(r.vs.map((x) => x.team))].join(", "))}</div><div class="sub">Seen ${r.later.length} more time${r.later.length === 1 ? "" : "s"} · ${E([...new Set(r.later.map((x) => x.team))].join(", "))}</div></div></div>`,
            )
            .join("")}</div>`
        : "")
    );
  }
  onFirstOpen("youth", () => {
    $("youth").innerHTML = youthView();
  });
  // ---- Other Games tab
  let ogroup = "date",
    ocountry = "";
  function otherView() {
    let loc = (m) =>
        String(m.location || "")
          .split(",")
          .pop()
          .trim() || "Unknown",
      byDesc = [...other]
        .filter((m) => !ocountry || loc(m) === ocountry)
        .sort((a, b) => b.iso.localeCompare(a.iso)),
      goals = other.reduce((a, m) => a + +m.hs + +m.as, 0),
      countries = new Set(other.map(loc)),
      grounds = new Set(other.map((m) => m.stadium)),
      comps = new Set(other.map((m) => m.competition)),
      att = other.filter((m) => +m.attendance),
      biggest = [...att].sort((a, b) => +b.attendance - +a.attendance)[0],
      far = [...other].sort((a, b) => (+b.miles || 0) - (+a.miles || 0))[0],
      // International competitions (UEFA, Olympics, friendlies...) stay as one group; domestic ones are
      // split by country so e.g. England's and Cyprus's "First Division" don't merge.
      intl = (c) => /UEFA|Olympic|Friendl|International|World Cup|Euro|Nations|Champions|Super Cup/i.test(c),
      compKey = (m) => (intl(m.competition) ? m.competition : `${m.competition}\u0001${loc(m)}`),
      keyFn = { date: () => "", country: loc, competition: compKey }[ogroup],
      groups = [...group(byDesc, keyFn)].sort(
        (a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]),
      ),
      ccOf = (c) => other.find((m) => loc(m) === c)?.hc;
    return (
      `<h2>Other Games</h2>` +
      statCards([
        [other.length, "Other games", "🌍", "not involving Coventry"],
        [
          countries.size,
          "Countries",
          "🗺️",
          `${groups.length && ogroup === "country" ? E(groups[0][0]) + " most" : ""}`,
        ],
        [grounds.size, "Grounds", "🏟️", `${comps.size} competitions`],
        [goals, "Goals seen", "⚽", `${(goals / other.length).toFixed(2)} per game`],
        [
          biggest ? Number(biggest.attendance).toLocaleString() : "–",
          "Biggest crowd",
          "👥",
          biggest ? E(biggest.stadium) : "",
        ],
      ]) +
      chart(
        "Games by country",
        [...group(other, loc)]
          .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
          .map(([c, ms]) => ({
            label: c,
            parts: [["B", ms.length]],
            value: `${ms.length} game${ms.length === 1 ? "" : "s"}`,
          })),
      ) +
      `<div class="tools"><div class="tabs" id="ogtabs" style="margin:0">${[
        ["date", "Date order"],
        ["country", "Group by country"],
        ["competition", "Group by competition"],
      ]
        .map(([k, l]) => `<button class="${k === ogroup ? "on" : ""}" data-og="${k}">${l}</button>`)
        .join("")}</div><select id="ocountry"><option value="">All countries</option>${[...countries]
        .sort()
        .map((c) => `<option${c === ocountry ? " selected" : ""}>${E(c)}</option>`)
        .join(
          "",
        )}</select><span class="sub" style="align-self:center">${byDesc.length} game${byDesc.length === 1 ? "" : "s"} shown</span></div>` +
      (ogroup === "date"
        ? byDesc.map(card).join("")
        : groups
            .map(
              ([k, ms]) =>
                `<section class="og"><div class="og-head">${(() => {
                  let [name, c] = k.split("\u0001"),
                    fc = ogroup === "country" ? k : c;
                  return `${fc && ccOf(fc) ? flag(ccOf(fc)) : ogroup === "competition" ? `<span class="og-intl">${/UEFA|Euro/i.test(name) ? "🇪🇺" : "🌍"}</span>` : ""}<h3>${ogroup === "competition" ? compLink(ms[0], name) : E(name)}${c ? ` <span class="og-c">${E(c)}</span>` : ""}</h3>`;
                })()}<span class="sub">${ms.length} game${ms.length === 1 ? "" : "s"} · ${((g) => `${g} goal${g === 1 ? "" : "s"}`)(ms.reduce((a, m) => a + +m.hs + +m.as, 0))}${ogroup !== "country" && !k.includes("\u0001") ? " · " + E([...new Set(ms.map(loc))].join(", ")) : ""}</span></div>${ms.map(card).join("")}</section>`,
            )
            .join("")) +
      (far?.miles
        ? `<p class="meta">Furthest trip: ${gLink(far.stadium)}, ${E(far.location)} · ${Number(far.miles).toLocaleString()} miles round trip.</p>`
        : "")
    );
  }
  onFirstOpen("other", () => {
    $("other").innerHTML = otherView();
  });
  $("other").addEventListener("click", (e) => {
    let b = e.target.closest("[data-og]");
    if (b) go({ v: "other", s: b.dataset.og });
  });
  $("other").addEventListener("change", (e) => {
    if (e.target.id !== "ocountry") return;
    ocountry = e.target.value;
    $("other").innerHTML = otherView();
  });
  // ---- Records > Players: podium leaderboards
  function avatar(name, cov) {
    let clean = name.replace(/\s*†/, ""),
      ini = clean
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w[0])
        .slice(0, 2)
        .join("")
        .toUpperCase(),
      h = [...clean].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
    return `<span class="av${cov ? " cov" : ""}" style="${cov ? "" : `background:hsl(${h},35%,46%)`}">${E(ini)}</span>`;
  }
  function plink(name) {
    return `<span class="link" data-player="${EA(name)}">${E(name)}</span>`;
  }
  function board(title, icon, rows, unit, link = plink) {
    rows = rows.filter((r) => r.v > 0 && !/not (yet )?identified|^unknown/i.test(r.name)).slice(0, 10);
    if (!rows.length) return "";
    let pod = [rows[1], rows[0], rows[2]]
      .map((r, i) =>
        r
          ? `<div class="pod p${[2, 1, 3][i]}">${avatar(r.name, r.cov)}<div class="pos">${[2, 1, 3][i]}</div><div class="pname">${link(r.name)}</div><div class="pval">${r.label ?? r.v}</div><div class="sub">${r.sub || unit}</div></div>`
          : "<div></div>",
      )
      .join("");
    return `<section class="lb"><h3><span class="rico">${icon}</span>${title}</h3><div class="podium">${pod}</div>${
      rows.length > 3
        ? `<ol class="lb-rest" start="4">${rows
            .slice(3)
            .map(
              (r, i) =>
                `<li><span class="rk">${i + 4}</span>${avatar(r.name, r.cov)}<span>${link(r.name)}${r.sub ? ` <span class="sub">${E(r.sub)}</span>` : ""}</span><b>${r.label ?? r.v}</b></li>`,
            )
            .join("")}</ol>`
        : ""
    }</section>`;
  }
  function playerRecords() {
    let on = (x) => !/unused|unconfirmed|unverified/i.test(x.role),
      rows = DB.players.map((p) => {
        let s = PSTAT[p.name],
          covApps = s.apps.filter((x) => isCov(x.team) && on(x)),
          vsApps = s.apps.filter((x) => !isCov(x.team) && isCov(x.opp) && on(x)),
          covGoals = p.goals.filter((g) => isCov(g.team)),
          vsGoals = p.goals.filter((g) => !isCov(g.team) && isCov(g.opp)),
          perGame = {};
        p.goals.forEach((g) => (perGame[g.id] = (perGame[g.id] || 0) + 1));
        let hauls = Object.entries(perGame),
          seasons = new Set(
            s.apps
              .filter(on)
              .map((x) => x.m?.season)
              .filter(Boolean),
          );
        return {
          p,
          s,
          cov: forCov(p),
          covApps: covApps.length,
          covStarts: covApps.filter((x) => x.role === "Starter").length,
          covSubs: covApps.filter((x) => /used sub/i.test(x.role)).length,
          vsApps: vsApps.length,
          covGoals: covGoals.length,
          vsGoals: vsGoals.length,
          braces: hauls.filter(([, n]) => n >= 2).length,
          tricks: hauls.filter(([, n]) => n >= 3).length,
          hauls,
          seasons: [...seasons].sort(),
        };
      }),
      top = (key, f = () => true) =>
        rows.filter(f).sort((a, b) => key(b) - key(a) || a.p.name.localeCompare(b.p.name)),
      R = (r, v, extra = {}) => ({ name: r.p.name, cov: r.cov, v, ...extra }),
      singles = rows
        .flatMap((r) => r.hauls.filter(([, n]) => n >= 3).map(([id, n]) => ({ r, id, n, m: MID[id] })))
        .sort((a, b) => b.n - a.n || (b.m?.iso || "").localeCompare(a.m?.iso || "")),
      gpg = top(
        (r) => r.covGoals / r.covApps,
        (r) => r.covApps >= 15,
      );
    return (
      `<p class="meta">Every Coventry side (first team, U21 and others) counts as Coventry. "Against Coventry" means playing for another club against a Coventry side. Click any name for the player's profile.</p>` +
      `<h3>Appearances</h3><div class="lb-grid">` +
      board(
        "Most Coventry appearances seen",
        "👕",
        top((r) => r.covApps).map((r) => R(r, r.covApps, { sub: `${r.covStarts} starts` })),
        "games",
      ) +
      board(
        "Most appearances against Coventry",
        "🛡️",
        top((r) => r.vsApps).map((r) =>
          R(r, r.vsApps, {
            sub: [...new Set(r.s.apps.filter((x) => !isCov(x.team)).map((x) => x.team))]
              .slice(0, 2)
              .join(", "),
          }),
        ),
        "games",
      ) +
      board(
        "Most watched overall",
        "👀",
        top((r) => r.s.games).map((r) => R(r, r.s.games)),
        "games",
      ) +
      board(
        "Super-sub: most sub appearances",
        "🔁",
        top((r) => r.covSubs).map((r) => R(r, r.covSubs)),
        "for Coventry",
      ) +
      `</div><h3>Goals</h3><div class="lb-grid">` +
      board(
        "Top Coventry scorers seen",
        "⚽",
        top((r) => r.covGoals).map((r) => R(r, r.covGoals, { sub: `in ${r.covApps} games` })),
        "goals",
      ) +
      board(
        "Most goals against Coventry",
        "😤",
        top((r) => r.vsGoals).map((r) => R(r, r.vsGoals)),
        "goals",
      ) +
      board(
        "Best goals per game (Coventry, 15+ games)",
        "🎯",
        gpg.map((r) =>
          R(r, r.covGoals / r.covApps, {
            label: (r.covGoals / r.covApps).toFixed(2),
            sub: `${r.covGoals} in ${r.covApps}`,
          }),
        ),
        "",
      ) +
      board(
        "Most braces seen (2+ in a game)",
        "✌️",
        top((r) => r.braces).map((r) =>
          R(r, r.braces, { sub: r.tricks ? `incl. ${r.tricks} hat-trick${r.tricks > 1 ? "s" : ""}` : "" }),
        ),
        "games",
      ) +
      `</div><h3>Discipline and longevity</h3><div class="lb-grid">` +
      board(
        "Most cards seen",
        "🟨",
        top((r) => r.s.y + 2 * r.s.r).map((r) =>
          R(r, r.s.y + r.s.r, {
            label: `${r.s.y}${r.s.r ? ` + ${r.s.r}🟥` : ""}`,
            sub: r.s.r ? "yellow + red" : "yellows",
          }),
        ),
        "",
      ) +
      board(
        "Seen across the most seasons",
        "📅",
        top((r) => r.seasons.length).map((r) =>
          R(r, r.seasons.length, { sub: `${r.seasons[0]} – ${r.seasons.at(-1)}` }),
        ),
        "seasons",
      ) +
      `</div><h3>Hat-tricks I've seen</h3>` +
      (singles.length
        ? `<div class="records">${singles
            .map(
              (h) =>
                `<div class="record"><h3>${h.n >= 4 ? h.n + " goals" : "Hat-trick"}</h3><p>${plink(h.r.p.name)}<span class="meta">${h.m ? `<a href="#${h.id}">${E(h.m.date)} · ${E(h.m.home)} ${h.m.hs}–${h.m.as} ${E(h.m.away)}</a> · ${E(h.m.competition)}` : ""}</span></p></div>`,
            )
            .join("")}</div>`
        : "<p>None yet.</p>")
    );
  }
  // One line per manager for Records and Statistics. As for players, every Coventry side counts as Coventry,
  // and joint managers each get the game.
  function managerRows() {
    let sum = (gs) => {
      let t = { g: gs.length, w: 0, d: 0, l: 0, gf: 0, ga: 0, run: 0, gs },
        run = 0;
      gs.forEach((x) => {
        t[x.r.toLowerCase()]++;
        t.gf += x.f;
        t.ga += x.a;
        run = x.r === "L" ? 0 : run + 1;
        t.run = Math.max(t.run, run);
      });
      t.pct = t.g ? t.w / t.g : 0;
      return t;
    };
    return Object.entries(MANAGERS).map(([name, gs]) => ({
      name,
      all: sum(gs),
      cov: sum(gs.filter((x) => isCov(x.team))),
      vs: sum(gs.filter((x) => isCov(x.opp) && !isCov(x.team))),
      teams: [...new Set(gs.map((x) => x.team))],
      first: gs[0].m,
      last: gs.at(-1).m,
    }));
  }
  function managerRecords() {
    let rows = managerRows(),
      wdl = (t) => `W${t.w} D${t.d} L${t.l}`,
      top = (key, f = () => true, tie = (r) => r.all.g) =>
        rows.filter(f).sort((a, b) => key(b) - key(a) || tie(b) - tie(a) || a.name.localeCompare(b.name)),
      R = (r, v, extra = {}) => ({ name: r.name, cov: r.cov.g > 0, v, ...extra }),
      mb = (title, icon, list, unit) => board(title, icon, list, unit, mgLink),
      // the clubs they managed against Coventry
      clubs = (r) => [...new Set(r.vs.gs.map((x) => x.team))].join(", "),
      span = (r) => (Date.parse(r.last.iso) - Date.parse(r.first.iso)) / 864e5 / 365.25,
      extreme = (sign) =>
        rows
          .map((r) => ({
            r,
            x: r.cov.gs
              .filter((x) => sign * (x.f - x.a) > 0)
              .sort((a, b) => sign * (b.f - b.a - (a.f - a.a)) || (sign > 0 ? b.f - a.f : b.a - a.a))[0],
          }))
          .filter((o) => o.x)
          .sort(
            (a, b) =>
              sign * (b.x.f - b.x.a - (a.x.f - a.x.a)) ||
              (sign > 0 ? b.x.f - a.x.f : b.x.a - a.x.a) ||
              a.r.name.localeCompare(b.r.name),
          )
          .map(({ r, x }) => R(r, Math.abs(x.f - x.a), { label: `${x.f}–${x.a}`, sub: `v ${x.opp}, ${x.m.date}` })),
      both = rows.filter((r) => r.cov.g && r.vs.g).sort((a, b) => b.all.g - a.all.g);
    return (
      `<p class="meta">Every Coventry side (first team, U21 and others) counts as Coventry. Results are the score after normal or extra time, so a game settled on penalties is a draw. Joint managers each get the game. Runs count only the games I saw. Click any name for the manager's page.</p>` +
      `<h3>In charge of Coventry</h3><div class="lb-grid">` +
      mb("Most Coventry games in charge", "👔", top((r) => r.cov.g).map((r) => R(r, r.cov.g, { sub: wdl(r.cov) })), "games") +
      mb(
        "Best win rate with Coventry (5+ games)",
        "🏆",
        top((r) => r.cov.pct, (r) => r.cov.g >= 5).map((r) => R(r, r.cov.pct, { label: pct(r.cov.w, r.cov.g), sub: wdl(r.cov) })),
        "",
      ) +
      mb(
        "Longest unbeaten run with Coventry",
        "🔥",
        top((r) => r.cov.run).map((r) => R(r, r.cov.run, { sub: wdl(r.cov) })),
        "games",
      ) +
      mb(
        "Goals a game with Coventry (5+ games)",
        "⚽",
        top((r) => r.cov.gf / r.cov.g, (r) => r.cov.g >= 5).map((r) =>
          R(r, r.cov.gf / r.cov.g, { label: (r.cov.gf / r.cov.g).toFixed(2), sub: `${r.cov.gf} in ${r.cov.g} games` }),
        ),
        "",
      ) +
      mb("Biggest win with Coventry", "💪", extreme(1), "") +
      mb("Heaviest defeat with Coventry", "😩", extreme(-1), "") +
      `</div><h3>Against Coventry</h3><div class="lb-grid">` +
      mb("Most games against Coventry", "⚔️", top((r) => r.vs.g).map((r) => R(r, r.vs.g, { sub: clubs(r) })), "games") +
      mb("Most wins against Coventry", "❌", top((r) => r.vs.w, () => true, (r) => -r.vs.g).map((r) => R(r, r.vs.w, { sub: `from ${r.vs.g} · ${clubs(r)}` })), "wins") +
      mb(
        "Beaten most often by Coventry",
        "✅",
        top((r) => r.vs.l, () => true, (r) => -r.vs.g).map((r) => R(r, r.vs.l, { sub: `from ${r.vs.g} · ${clubs(r)}` })),
        "defeats",
      ) +
      mb(
        "Longest unbeaten run against Coventry",
        "🛡️",
        top((r) => r.vs.run, () => true, (r) => r.vs.w).map((r) => R(r, r.vs.run, { sub: wdl(r.vs) })),
        "games",
      ) +
      `</div><h3>Seen most</h3><div class="lb-grid">` +
      mb("Most watched overall", "👀", top((r) => r.all.g).map((r) => R(r, r.all.g, { sub: r.teams.length > 1 ? `${r.teams.length} teams` : r.teams[0] })), "games") +
      mb("Most different teams", "🧳", top((r) => r.teams.length, (r) => r.teams.length > 1).map((r) => R(r, r.teams.length, { sub: r.teams.join(", ") })), "teams") +
      mb(
        "Longest span watching a manager",
        "📅",
        top(span, (r) => r.all.g > 1).map((r) => R(r, span(r), { label: `${span(r).toFixed(1)} yrs`, sub: `${r.first.iso.slice(0, 4)}–${r.last.iso.slice(0, 4)}` })),
        "",
      ) +
      `</div>` +
      (both.length
        ? `<h3>Managed Coventry and faced them</h3><div class="records">${both
            .map(
              (r) =>
                `<div class="record"><h3>${mgLink(r.name)}</h3><p>${wdl(r.cov)}<span class="meta">with Coventry, ${r.cov.g} game${r.cov.g === 1 ? "" : "s"}<br>${wdl(r.vs)} against them with ${E(clubs(r))}</span></p></div>`,
            )
            .join("")}</div>`
        : "")
    );
  }
  function statManagers() {
    let rows = managerRows(),
      covs = rows.filter((r) => r.cov.g).sort((a, b) => b.cov.g - a.cov.g || a.name.localeCompare(b.name)),
      faced = rows.filter((r) => r.vs.g).sort((a, b) => b.vs.g - a.vs.g || b.vs.w - a.vs.w || a.name.localeCompare(b.name)),
      once = rows.filter((r) => r.all.g === 1).length,
      many = rows.filter((r) => r.teams.length > 1).length,
      also = rows.filter((r) => samePerson(r.name)).length,
      newBy = {};
    rows.forEach((r) => (newBy[r.first.season] = (newBy[r.first.season] || 0) + 1));
    return (
      statCards([
        [rows.length, "Managers seen", "👔", `${once} of them only once`],
        [covs.length, "Coventry managers", "🏠", "any Coventry side, caretakers included"],
        [faced.length, "Faced Coventry", "⚔️", "in the other dugout"],
        [many, "With more than one team", "🧳", "seen at different clubs"],
        [also, "Seen as a player too", "👕", "player pages are linked"],
      ]) +
      `<div class="chart-grid">${chart(
        "Coventry record by manager",
        covs.map((r) => ({ ...wdlRow(r.name, r.cov), html: mgLink(r.name) })),
        { legend: wdlLegend() },
      )}${chart(
        "Most faced managers (their results v Coventry)",
        faced.slice(0, 15).map((r) => ({ ...wdlRow(r.name, r.vs), html: mgLink(r.name) })),
        { legend: wdlLegend() },
      )}</div>` +
      `<div class="chart-grid">${chart(
        "New managers seen each season",
        Object.entries(newBy)
          .sort((a, b) => b[0].localeCompare(a[0]))
          .map(([se, n]) => ({ label: se, parts: [["W", n]], value: n })),
      )}</div>` +
      `<h3>Every manager</h3>${searchBox("Search managers or teams")}` +
      T(
        ["Manager", "Teams", "Games", "W", "D", "L", "GF", "GA", "Win %", "v Cov", "First seen", "Last seen"],
        rows
          .sort((a, b) => b.all.g - a.all.g || a.name.localeCompare(b.name))
          .map(
            (r) =>
              `<tr><td>${mgLink(r.name)}</td><td class="sub">${r.teams.map(E).join(", ")}</td><td>${r.all.g}</td><td>${r.all.w}</td><td>${r.all.d}</td><td>${r.all.l}</td><td>${r.all.gf}</td><td>${r.all.ga}</td><td>${pct(r.all.w, r.all.g)}</td><td>${r.vs.g || ""}</td><td class="sub">${r.first.iso}</td><td class="sub">${r.last.iso}</td></tr>`,
          ),
      )
    );
  }
  // Totals for a list of one referee's games: g, w, d, l count Coventry games only, cards count every game
  function refereeSum(gs) {
    let t = { n: gs.length, g: 0, w: 0, d: 0, l: 0, y: 0, red: 0, covY: 0, covRed: 0, oppY: 0, oppRed: 0, run: 0 },
      run = 0;
    gs.forEach((x) => {
      t.y += x.y;
      t.red += x.red;
      if (!x.r) return;
      t.g++;
      t[x.r.toLowerCase()]++;
      t.covY += x.covY;
      t.covRed += x.covRed;
      t.oppY += x.y - x.covY;
      t.oppRed += x.red - x.covRed;
      run = x.r === "L" ? 0 : run + 1;
      t.run = Math.max(t.run, run);
    });
    t.perGame = (t.y + t.red) / t.n;
    return t;
  }
  function refereeRows() {
    return Object.entries(REFEREES).map(([name, gs]) => ({
      name,
      gs,
      ...refereeSum(gs),
      comps: [...new Set(gs.map((x) => cKey(x.m)))],
      first: gs[0].m,
      last: gs.at(-1).m,
    }));
  }
  function refereeRecords() {
    let rows = refereeRows(),
      wdl = (r) => `W${r.w} D${r.d} L${r.l}`,
      shown = (r) => `${r.y} yellow, ${r.red} red`,
      top = (key, f = () => true, tie = (r) => r.n) =>
        rows.filter(f).sort((a, b) => key(b) - key(a) || tie(b) - tie(a) || a.name.localeCompare(b.name)),
      rb = (title, icon, list, unit) => board(title, icon, list, unit, rfLink),
      cov5 = (r) => r.g >= 5,
      five = (r) => r.n >= 5,
      span = (r) => (Date.parse(r.last.iso) - Date.parse(r.first.iso)) / 864e5 / 365.25,
      // each referee's most card-filled game
      busiest = rows
        .map((r) => ({ r, x: [...r.gs].sort((a, b) => b.y + b.red - a.y - a.red || b.red - a.red)[0] }))
        .sort((a, b) => b.x.y + b.x.red - a.x.y - a.x.red || b.x.red - a.x.red || a.r.name.localeCompare(b.r.name));
    return (
      `<p class="meta">Every Coventry side (first team, U21 and others) counts as Coventry. A game settled on penalties is a draw. A second yellow counts as a yellow and a red. Runs count only the games I saw. Click any name for the referee's page.</p>` +
      `<h3>Seen most</h3><div class="lb-grid">` +
      rb("Most games refereed", "⚖️", top((r) => r.n).map((r) => ({ name: r.name, v: r.n })), "games") +
      rb("Longest span watching a referee", "📅", top(span, (r) => r.n > 1).map((r) => ({ name: r.name, v: span(r), label: `${span(r).toFixed(1)} yrs`, sub: `${r.first.iso.slice(0, 4)}–${r.last.iso.slice(0, 4)}` })), "") +
      `</div><h3>With Coventry</h3><div class="lb-grid">` +
      rb("Best Coventry win rate (5+ games)", "🏆", top((r) => r.w / r.g, cov5, (r) => r.g).map((r) => ({ name: r.name, v: r.w / r.g, label: pct(r.w, r.g), sub: wdl(r) })), "") +
      rb("Highest Coventry defeat rate (5+ games)", "😩", top((r) => r.l / r.g, cov5, (r) => r.g).map((r) => ({ name: r.name, v: r.l / r.g, label: pct(r.l, r.g), sub: wdl(r) })), "") +
      rb("Most Coventry wins", "✅", top((r) => r.w, () => true, (r) => -r.g).map((r) => ({ name: r.name, v: r.w, sub: `from ${r.g}` })), "wins") +
      rb("Most Coventry defeats", "❌", top((r) => r.l, () => true, (r) => -r.g).map((r) => ({ name: r.name, v: r.l, sub: `from ${r.g}` })), "defeats") +
      rb("Longest Coventry unbeaten run", "🔥", top((r) => r.run, () => true, (r) => r.w).map((r) => ({ name: r.name, v: r.run, sub: wdl(r) })), "games") +
      `</div><h3>Cards</h3><div class="lb-grid">` +
      rb("Most cards shown", "🟨", top((r) => r.y + r.red).map((r) => ({ name: r.name, v: r.y + r.red, sub: shown(r) })), "cards") +
      rb("Most reds shown", "🟥", top((r) => r.red, () => true, (r) => -r.n).map((r) => ({ name: r.name, v: r.red, sub: `in ${r.n} game${r.n === 1 ? "" : "s"}` })), "reds") +
      rb("Strictest: cards a game (5+ games)", "📈", top((r) => r.perGame, five).map((r) => ({ name: r.name, v: r.perGame, label: r.perGame.toFixed(1), sub: shown(r) })), "") +
      rb("Most lenient: cards a game (5+ games)", "🕊️", top((r) => -r.perGame, five).map((r) => ({ name: r.name, v: 1, label: r.perGame.toFixed(1), sub: shown(r) })), "") +
      rb("Most cards in one game", "🗂️", busiest.map(({ r, x }) => ({ name: r.name, v: x.y + x.red, sub: `${x.m.home} v ${x.m.away}, ${x.m.date}` })), "cards") +
      `</div>`
    );
  }
  function statReferees() {
    let rows = refereeRows().sort((a, b) => b.n - a.n || b.g - a.g || a.name.localeCompare(b.name)),
      none = DB.matches.filter((m) => !m.referee).length,
      sum = (k) => rows.reduce((a, r) => a + r[k], 0),
      newBy = {};
    rows.forEach((r) => (newBy[r.first.season] = (newBy[r.first.season] || 0) + 1));
    return (
      statCards([
        [rows.length, "Referees seen", "⚖️", `${rows.filter((r) => r.n === 1).length} of them only once`],
        [rows.filter((r) => r.g).length, "Refereed Coventry", "🏠", "any Coventry side"],
        [rows.filter((r) => r.n >= 5).length, "Seen 5 times or more", "🔁", `most is ${rows[0].n}`],
        [(sum("y") + sum("red")).toLocaleString(), "Cards shown", "🗂️", `${sum("y").toLocaleString()} yellow, ${sum("red")} red · ${((sum("y") + sum("red")) / sum("n")).toFixed(1)} a game`],
        [none, "Games with no referee recorded", "❔", "mostly friendlies"],
      ]) +
      `<div class="chart-grid">${chart(
        "Coventry record by referee (15 most seen)",
        [...rows]
          .sort((a, b) => b.g - a.g || b.w - a.w || a.name.localeCompare(b.name))
          .slice(0, 15)
          .map((r) => ({ ...wdlRow(r.name, r), html: rfLink(r.name) })),
        { legend: wdlLegend() },
      )}${chart(
        "New referees seen each season",
        Object.entries(newBy)
          .sort((a, b) => b[0].localeCompare(a[0]))
          .map(([se, n]) => ({ label: se, parts: [["B", n]], value: n })),
      )}</div>` +
      `<h3>Every referee</h3><p class="meta">W, D, L and Win % are Coventry's results. Cards count both teams, and a second yellow counts as a yellow and a red.</p>${searchBox("Search referees")}` +
      T(
        ["Referee", "Games", "Coventry games", "W", "D", "L", "Win %", "Yellows", "Reds", "Cards a game", "First seen", "Last seen"],
        rows.map(
          (r) =>
            `<tr><td>${rfLink(r.name)}</td><td>${r.n}</td>${(r.g ? [r.g, r.w, r.d, r.l, pct(r.w, r.g)] : ["", "", "", "", ""]).map((v) => `<td>${v}</td>`).join("")}<td>${r.y}</td><td>${r.red}</td><td>${r.perGame.toFixed(1)}</td><td class="sub">${r.first.iso}</td><td class="sub">${r.last.iso}</td></tr>`,
        ),
      )
    );
  }
  // ---- Records > Competitions. Names are grouped as on the competition pages (cKey). The Coventry boards count
  // first-team games only, as Statistics > Competitions does; the "all games" boards count every game seen.
  function compRecords() {
    let on = (x) => !/unused|unconfirmed|unverified/i.test(x.role),
      sum = (list, f) => list.reduce((a, x) => a + f(x), 0),
      goals = (m) => +m.hs + +m.as,
      count = (m, icon) => m.events.filter((e) => e.icon.includes(icon)).length,
      games = (n) => `${n} game${n === 1 ? "" : "s"}`,
      wdl = (r) => `W${r.w} D${r.d} L${r.l}`,
      link = (k, text = k) => `<span class="link" data-comp="${EA(k)}">${E(text)}</span>`,
      // the first game with the highest score, so the oldest wins a tie
      first = (list, ...keys) =>
        [...list].sort((a, b) => keys.reduce((d, k) => d || k(b) - k(a), 0))[0],
      // longest run of games that pass the test
      run = (ms, ok) => {
        let n = 0,
          top = 0;
        ms.forEach((m) => (top = Math.max(top, (n = ok(m) ? n + 1 : 0))));
        return top;
      },
      leader = (names) => {
        let c = {};
        names.forEach((n) => (c[n] = (c[n] || 0) + 1));
        let max = Math.max(0, ...Object.values(c));
        return { n: max, names: Object.keys(c).filter((k) => c[k] === max).sort((a, b) => a.localeCompare(b)) };
      },
      cov = [...group(seniorAsc, cKey)].map(([name, ms]) => ({
        name,
        ms,
        ...tally(ms),
        unbeaten: run(ms, (m) => m.wdl !== "L"),
        winless: run(ms, (m) => m.wdl !== "W"),
        win: first(ms.filter((m) => m.wdl === "W"), covMargin, (m) => +m.cg),
        loss: first(ms.filter((m) => m.wdl === "L"), (m) => -covMargin(m), (m) => +m.og),
        crowd: first(ms.filter((m) => +m.attendance), (m) => +m.attendance),
        scorer: leader(
          ms.flatMap((m) =>
            m.events
              .filter((e) => e.icon === "⚽" && !e.og && isCov(e.team) && e.player && !/not (yet )?identified|^unknown/i.test(e.player))
              .map((e) => e.player),
          ),
        ),
        player: leader(ms.flatMap((m) => [...new Set([...m.hp, ...m.ap].filter((x) => x.kind === "cov" && on(x)).map((x) => x.name))])),
      })),
      all = [...group(chrono, cKey)].map(([name, ms]) => {
        let att = ms.filter((m) => +m.attendance);
        return {
          name,
          g: ms.length,
          att,
          avg: att.length ? sum(att, (m) => +m.attendance) / att.length : 0,
          perGame: sum(ms, goals) / ms.length,
          y: sum(ms, (m) => count(m, "🟨")),
          red: sum(ms, (m) => count(m, "🟥")),
          crowd: first(att, (m) => +m.attendance),
          high: first(ms, goals),
          grounds: new Set(ms.map((m) => m.stadium)).size,
          teams: new Set(ms.flatMap((m) => [m.home, m.away])).size,
          span: (dayNo(ms.at(-1)) - dayNo(ms[0])) / 365.25,
          years: `${ms[0].iso.slice(0, 4)}–${ms.at(-1).iso.slice(0, 4)}`,
        };
      }),
      top = (rows, key, f = () => true, tie = (r) => r.g) =>
        rows.filter(f).sort((a, b) => key(b) - key(a) || tie(b) - tie(a) || a.name.localeCompare(b.name)),
      cb = (title, icon, list, unit = "") => board(title, icon, list, unit, link),
      five = (r) => r.g >= 5,
      fixture = (m) => `${m.home} v ${m.away}, ${m.date}`,
      cards = (r) => r.y + r.red,
      item = (label, value, sub) => `<div class="gp-li"><span class="gp-who">${label}<span class="sub">${sub}</span></span><b>${value}</b></div>`,
      game = (label, m, value) => (m ? item(label, mlink(m, value), E(fixture(m))) : ""),
      who = (label, x, unit) =>
        x.n ? item(label, x.n, x.names.length > 3 ? `${x.names.length} players level` : x.names.map(plink).join(", ") + ` · ${unit}${x.n === 1 ? "" : "s"}`) : "";
    return (
      `<p class="meta">A game settled on penalties is a draw. Runs count only the games I saw. League play-offs are kept apart from the league itself. Click any competition for its page.</p>` +
      `<h3>Coventry first team</h3><div class="lb-grid">` +
      cb("Best win rate (5+ games)", "🏆", top(cov, (r) => r.pct, five).map((r) => ({ name: r.name, v: r.pct, label: pct(r.w, r.g), sub: wdl(r) }))) +
      cb("Highest defeat rate (5+ games)", "😩", top(cov, (r) => r.l / r.g, five).map((r) => ({ name: r.name, v: r.l / r.g, label: pct(r.l, r.g), sub: wdl(r) }))) +
      cb("Longest unbeaten run", "🔥", top(cov, (r) => r.unbeaten, (r) => r.unbeaten > 1).map((r) => ({ name: r.name, v: r.unbeaten, sub: `in ${games(r.g)}` }))) +
      cb("Longest run without a win", "🌧️", top(cov, (r) => r.winless, (r) => r.winless > 1).map((r) => ({ name: r.name, v: r.winless, sub: `in ${games(r.g)}` }))) +
      cb("Coventry goals a game (5+ games)", "⚽", top(cov, (r) => r.gf / r.g, five).map((r) => ({ name: r.name, v: r.gf / r.g, label: (r.gf / r.g).toFixed(2), sub: `${r.gf} in ${games(r.g)}` }))) +
      cb("Goals conceded a game (5+ games)", "🥅", top(cov, (r) => r.ga / r.g, five).map((r) => ({ name: r.name, v: r.ga / r.g, label: (r.ga / r.g).toFixed(2), sub: `${r.ga} in ${games(r.g)}` }))) +
      `</div><h3>Coventry's records in each competition</h3><div class="lb-grid">` +
      top(cov, (r) => r.g)
        .map(
          (r) =>
            `<section class="lb"><h3><span class="rico">🏆</span>${link(r.name)}</h3><div class="sub">${games(r.g)} · ${wdl(r)}</div><div class="gp-list">` +
            game("Biggest win", r.win, r.win && `${r.win.hs}–${r.win.as}`) +
            game("Heaviest defeat", r.loss, r.loss && `${r.loss.hs}–${r.loss.as}`) +
            game("Biggest crowd", r.crowd, r.crowd && num(r.crowd.attendance)) +
            who("Top scorer", r.scorer, "goal") +
            who("Most appearances", r.player, "game") +
            `</div></section>`,
        )
        .join("") +
      `</div><h3>All games I've seen</h3><div class="lb-grid">` +
      cb("Most games seen", "👀", top(all, (r) => r.g).map((r) => ({ name: r.name, v: r.g })), "games") +
      cb("Longest span", "📅", top(all, (r) => r.span, (r) => r.g > 1).map((r) => ({ name: r.name, v: r.span, label: `${r.span.toFixed(1)} yrs`, sub: r.years }))) +
      cb("Biggest crowd", "👥", top(all, (r) => +r.crowd.attendance, (r) => r.crowd).map((r) => ({ name: r.name, v: +r.crowd.attendance, label: num(r.crowd.attendance), sub: fixture(r.crowd) }))) +
      cb("Highest average crowd (3+ games)", "📣", top(all, (r) => r.avg, (r) => r.att.length >= 3).map((r) => ({ name: r.name, v: r.avg, label: num(Math.round(r.avg)), sub: games(r.att.length) }))) +
      cb("Highest-scoring game", "🎯", top(all, (r) => goals(r.high)).map((r) => ({ name: r.name, v: goals(r.high), label: `${r.high.hs}–${r.high.as}`, sub: fixture(r.high) }))) +
      cb("Goals a game (3+ games)", "⚽", top(all, (r) => r.perGame, (r) => r.g >= 3).map((r) => ({ name: r.name, v: r.perGame, label: r.perGame.toFixed(2), sub: games(r.g) }))) +
      cb("Cards a game (3+ games)", "🟨", top(all, (r) => cards(r) / r.g, (r) => r.g >= 3).map((r) => ({ name: r.name, v: cards(r) / r.g, label: (cards(r) / r.g).toFixed(1), sub: `${r.y} yellow, ${r.red} red` }))) +
      cb("Most grounds", "🏟️", top(all, (r) => r.grounds, (r) => r.g > 1).map((r) => ({ name: r.name, v: r.grounds, sub: `${r.teams} teams` }))) +
      `</div>`
    );
  }
  // ---- Statistics > Positions and Records > Positions. Coventry first-team games only, friendlies included, as in
  // My Coventry XI. A player counts at the first position listed in data/positions.json, wherever they played on the
  // day. Players with only a general position (DF, MF, FW, FB, WG) count in the wider groups, not in a single position.
  const POS_JOBS = [
    ["Goalkeeper", "GK", "🧤"],
    ["Left back", "LB", "⬅️"],
    ["Centre back", "CB", "🧱"],
    ["Right back", "RB", "➡️"],
    ["Central midfield", "CM DM", "⚙️"],
    ["Attacking midfield", "AM", "🎨"],
    ["Left side", "LM LW", "↖️"],
    ["Right side", "RM RW", "↗️"],
    ["Striker", "ST", "🎯"],
  ];
  const POS_LINES = [
    ["Goalkeepers", "GK"],
    ["Centre backs", "CB"],
    ["Full backs", "LB RB FB"],
    ["Central midfielders", "CM DM"],
    ["Attacking midfielders", "AM"],
    ["Wide players", "LM RM LW RW WG"],
    ["Strikers", "ST"],
  ];
  const POS_GROUPS = ["Goalkeepers", "Defenders", "Midfielders", "Forwards"];
  let POSD;
  function posData() {
    if (POSD) return POSD;
    let P = {},
      pairs = { CB: {}, ST: {} },
      bySeason = {},
      sides = (m) => [...m.hp, ...m.ap].filter((x) => x.kind === "cov" && !/unused|unconfirmed|unverified/i.test(x.role)),
      // 45+2 belongs to the 45th minute, so added time stays with the keeper who was on
      minute = (e) => parseInt(e.min, 10),
      get = (name) =>
        (P[name] ||= {
          name,
          code: posCodes(name)[0] || "",
          group: POS_NAMES[posCodes(name)[0]]?.[1] || "",
          g: 0,
          starts: 0,
          goals: 0,
          y: 0,
          red: 0,
          // goalkeepers only
          mins: 0,
          conceded: 0,
          clean: 0,
          run: 0,
          dry: 0,
          dryFrom: null,
          best: { mins: 0 },
        });
    seniorAsc.forEach((m) => {
      let on = sides(m),
        goals = m.events.filter((e) => e.icon === "⚽"),
        against = goals.filter((e) => !isCov(e.team)).map(minute).sort((a, b) => a - b),
        full = m.aet ? 120 : 90,
        se = (bySeason[m.season] ||= { s: m.season, Goalkeepers: 0, Defenders: 0, Midfielders: 0, Forwards: 0, own: 0, all: 0 });
      on.forEach((x) => {
        let p = get(x.name);
        p.g++;
        if (x.role === "Starter") p.starts++;
        if (p.code !== "GK") return;
        let mins = +x.minutes || 0,
          sub = x.role !== "Starter",
          from = sub ? full - mins : 0,
          to = from + mins,
          let_in = against.filter((t) => (sub ? t > from : true) && (to >= full || t <= to)),
          at = from,
          stop = (t) => {
            p.dry += t - at;
            if (p.dry > p.best.mins) p.best = { mins: p.dry, from: p.dryFrom || m, to: m };
            at = t;
          };
        p.mins += mins;
        p.conceded += let_in.length;
        if (mins >= full && !let_in.length) p.clean++;
        if (!p.dry) p.dryFrom = m;
        let_in.forEach((t) => {
          stop(Math.min(t, to));
          p.dry = 0;
          p.dryFrom = m;
        });
        stop(to);
      });
      goals
        .filter((e) => isCov(e.team))
        .forEach((e) => {
          se.all++;
          if (e.og) return se.own++;
          let p = get(e.player);
          p.goals++;
          if (p.group) se[p.group]++;
        });
      m.events
        .filter((e) => isCov(e.team) && !e.staff && /🟨|🟥/u.test(e.icon))
        .forEach((e) => {
          let p = get(e.player);
          if (e.icon.includes("🟨")) p.y++;
          if (e.icon.includes("🟥")) p.red++;
        });
      for (let code of ["CB", "ST"]) {
        let names = on
          .filter((x) => x.role === "Starter" && get(x.name).code === code)
          .map((x) => x.name)
          .sort((a, b) => a.localeCompare(b));
        names.forEach((a, i) =>
          names.slice(i + 1).forEach((b) => {
            let r = (pairs[code][a + "|" + b] ||= { name: a + "|" + b, names: [a, b], ms: [], goals: 0 });
            r.ms.push(m);
            r.goals += goals.filter((e) => isCov(e.team) && !e.og && (e.player === a || e.player === b)).length;
          }),
        );
      }
    });
    let most = (a, b) => b.g - a.g || b.starts - a.starts || b.goals - a.goals || a.name.localeCompare(b.name),
      list = Object.values(P).filter((p) => p.g).sort(most),
      duo = (o) =>
        Object.values(o)
          .map((r) => ({ ...r, ...tally(r.ms), clean: r.ms.filter((m) => +m.og === 0).length }))
          .sort((a, b) => b.g - a.g || b.pct - a.pct || a.name.localeCompare(b.name));
    return (POSD = {
      list,
      at: (codes) => list.filter((p) => codes.split(" ").includes(p.code)),
      keepers: list.filter((p) => p.code === "GK"),
      general: list.filter((p) => ["DF", "MF", "FW", "FB", "WG"].includes(p.code)).length,
      seasons: Object.values(bySeason).sort((a, b) => a.s.localeCompare(b.s)),
      cb: duo(pairs.CB),
      st: duo(pairs.ST),
    });
  }
  const pairLink = (n) => `<span class="pair">${n.split("|").map(plink).join(" &amp; ")}</span>`;
  // "Bobby Thomas & Liam Kitching" as one entry on a leaderboard, with both players linked
  function pairBoard(title, icon, list, unit) {
    return board(title, icon, list, unit, pairLink);
  }
  const POS_NOTE = `Coventry first-team games I was at, friendlies included. Each player counts at their <b>usual position</b>, not always where they played that day.`;
  function posXI(d) {
    let used = {},
      count = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`,
      job = (t) => POS_JOBS.find((x) => x[0] === t),
      pick = (t) => ((used[t] = (used[t] ?? -1) + 1), d.at(job(t)[1])[used[t]]),
      shape = [["Goalkeeper"], ["Left back", "Centre back", "Centre back", "Right back"], ["Central midfield", "Central midfield"], ["Left side", "Attacking midfield", "Right side"], ["Striker"]],
      slot = (t) => {
        let p = pick(t);
        return p
          ? `<button type="button" class="xi-slot${t === "Goalkeeper" ? " gk" : ""}" data-player="${EA(p.name)}" aria-label="${EA(`${t}: ${E(p.name)}, ${count(p.g, "game")}`)}"><svg viewBox="0 0 48 44" aria-hidden="true"><path d="M16 3 4 9 1 20l8 3v18h30V23l8-3-3-11-12-6c-2 5-14 5-16 0z"/></svg><i>${p.g}</i><b>${E(p.name).replace(/^\S+\s+(?=[^\s†])/, "")}</b><span>${t}</span></button>`
          : "";
      };
    return `<h3>My most seen XI</h3><p class="meta">The players I've watched most in each position. The number on the shirt is games seen.</p><div class="xi-wrap"><div class="xi-pitch">${shape.map((row) => `<div class="xi-row">${row.map(slot).join("")}</div>`).join("")}</div><div class="xi-side">${T(
      ["Position", "Most seen", "Next in line"],
      POS_JOBS.map(([t, codes]) => {
        let n = ["Centre back", "Central midfield"].includes(t) ? 2 : 1,
          ps = d.at(codes),
          show = (p) => `${plink(p.name)} <b>${p.g}</b>`;
        return `<tr><td>${t}</td><td>${ps.slice(0, n).map(show).join("<br>")}</td><td>${ps.slice(n, n + 1).map(show).join("") || "—"}</td></tr>`;
      }),
    )}</div></div>`;
  }
  function statPositions() {
    let d = posData(),
      sum = (list, k) => list.reduce((a, p) => a + p[k], 0),
      all = sum(d.seasons, "all"),
      own = sum(d.seasons, "own"),
      groups = POS_GROUPS.map((t) => ({ t, ps: d.list.filter((p) => p.group === t) })).map((x) => ({ ...x, goals: sum(x.ps, "goals"), g: sum(x.ps, "g") })),
      grp = (t) => groups.find((x) => x.t === t),
      lines = POS_LINES.map(([t, codes]) => {
        let ps = d.at(codes);
        return { t, n: ps.length, g: sum(ps, "g"), goals: sum(ps, "goals"), y: sum(ps, "y"), red: sum(ps, "red") };
      }),
      rate = (r) => (r.y + r.red) / r.g,
      every = (r) => (r.y + r.red ? (r.g / (r.y + r.red)).toFixed(1) : "–"),
      SE = d.seasons,
      cats = SE.map((r) => r.s),
      pairRow = (r, last) =>
        `<tr><td>${pairLink(r.name)}</td><td>${r.g}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${pct(r.w, r.g)}</td><td>${r.gf}</td><td>${r.ga}</td><td>${last}</td></tr>`,
      pairHead = (last) => ["Partnership", "Starts together", "W", "D", "L", "Win %", "GF", "GA", last];
    return (
      `<p class="meta">${POS_NOTE} ${d.general} players have only a general position, such as "midfielder", so they are in the wider totals but not under a single position.</p>` +
      statCards([
        [grp("Defenders").goals, "Goals from defenders", "🧱", `${pct(grp("Defenders").goals, all)} of the ${all} I've seen`],
        [grp("Midfielders").goals, "Goals from midfielders", "⚙️", pct(grp("Midfielders").goals, all)],
        [grp("Forwards").goals, "Goals from forwards", "🎯", `${pct(grp("Forwards").goals, all)}, wingers included`],
        [d.keepers.length, "Goalkeepers seen", "🧤", `${sum(d.keepers, "clean")} clean sheets between them`],
        [d.cb.length, "Centre back pairs", "🤝", "started a game together"],
      ]) +
      posXI(d) +
      `<h3>Goals by position</h3><div class="chart-grid pos-charts">` +
      svgTrend(
        "Coventry goals each season",
        cats,
        [
          { name: "Defenders", type: "bar", c: "#0d3b5c", v: SE.map((r) => r.Defenders) },
          { name: "Midfielders", type: "bar", c: "#6cc4ea", v: SE.map((r) => r.Midfielders) },
          { name: "Forwards", type: "bar", c: "#e0b020", v: SE.map((r) => r.Forwards) },
          { name: "Own goals", type: "bar", c: "#aab3b8", v: SE.map((r) => r.own) },
        ],
        { foot: `Only the games I was at. ${own} were own goals by the other side.` },
      ) +
      chart(
        "Goals from each position",
        [...lines].filter((r) => r.goals).sort((a, b) => b.goals - a.goals).map((r) => ({ label: r.t, parts: [["B", r.goals]], value: `${r.goals} · 1 every ${(r.g / r.goals).toFixed(1)} games` })),
      ) +
      `</div>` +
      T(
        ["Season", "Defenders", "Midfielders", "Forwards", "Own goals", "Total", "Forwards' share"],
        [...SE].reverse().map((r) => `<tr><td>${r.s}</td><td>${r.Defenders}</td><td>${r.Midfielders}</td><td>${r.Forwards}</td><td>${r.own}</td><td>${r.all}</td><td>${pct(r.Forwards, r.all)}</td></tr>`),
      ) +
      `<h3>Cards by position</h3><p class="meta">The longer the bar, the more often they are carded. A second yellow counts as a yellow and a red.</p><div class="chart-grid pos-charts">` +
      chart(
        "How often each position is carded",
        [...lines].sort((a, b) => rate(b) - rate(a)).map((r) => ({ label: r.t, parts: [["Y", Math.round(rate(r) * 1000) / 10]], value: `1 every ${every(r)} games` })),
      ) +
      chart(
        "Cards in all",
        [...lines].sort((a, b) => b.y + b.red - a.y - a.red).map((r) => ({ label: r.t, parts: [["Y", r.y], ["L", r.red]], value: `${r.y} yellow, ${r.red} red` })),
        { legend: [["Y", "Yellow"], ["L", "Red"]] },
      ) +
      `</div><h3>Goalkeepers</h3><p class="meta">A clean sheet means the keeper played the whole game. Goals conceded are only those let in while they were on the pitch, and penalty shootouts are left out. The longest run covers only the games I saw.</p>` +
      T(
        ["Goalkeeper", "Games", "Clean sheets", "Clean sheet %", "Conceded", "Conceded per 90 mins", "Longest without conceding"],
        d.keepers.map((p) => `<tr><td>${plink(p.name)}</td><td>${p.g}</td><td>${p.clean}</td><td>${pct(p.clean, p.g)}</td><td>${p.conceded}</td><td>${p.mins ? ((90 * p.conceded) / p.mins).toFixed(2) : "–"}</td><td>${p.best.mins} mins</td></tr>`),
      ) +
      `<h3>Centre back partnerships</h3><p class="meta">Centre backs who started the same game, and Coventry's results (a game settled on penalties is a draw). In a back three, each pair counts. The 15 I've seen most.</p>` +
      T(pairHead("Clean sheets"), d.cb.slice(0, 15).map((r) => pairRow(r, r.clean))) +
      `<h3>Strike partnerships</h3><p class="meta">Strikers who started the same game. One of them may have played wide. The 15 I've seen most.</p>` +
      T(pairHead("Goals between them"), d.st.slice(0, 15).map((r) => pairRow(r, r.goals))) +
      `<h3>Every position</h3>${searchBox("Search players or positions")}` +
      T(
        ["Player", "Usual position", "Games", "Starts", "Goals", "Yellows", "Reds"],
        d.list.map((p) => `<tr><td>${plink(p.name)}</td><td>${POS_NAMES[p.code]?.[0] || "Not known"}</td><td>${p.g}</td><td>${p.starts}</td><td>${p.goals}</td><td>${p.y}</td><td>${p.red}</td></tr>`),
      )
    );
  }
  function posRecords() {
    let d = posData(),
      games = (n) => `${n} game${n === 1 ? "" : "s"}`,
      wdl = (r) => `W${r.w} D${r.d} L${r.l}`,
      by = (list, key, tie = () => 0) => [...list].sort((a, b) => key(b) - key(a) || tie(b) - tie(a) || a.name.localeCompare(b.name)),
      inGroup = (t) => d.list.filter((p) => p.group === t),
      cards = (p) => p.y + p.red,
      // fewer games first when level: it took them less time
      scorers = (title, icon, list) => board(title, icon, by(list, (p) => p.goals, (p) => -p.g).map((p) => ({ name: p.name, v: p.goals, sub: `in ${games(p.g)}` })), "goals"),
      booked = (title, icon, list) => board(title, icon, by(list, cards, (p) => -p.g).map((p) => ({ name: p.name, v: cards(p), sub: `${p.y} yellow, ${p.red} red` })), "cards"),
      keep10 = d.keepers.filter((p) => p.g >= 10),
      per90 = (p) => (90 * p.conceded) / p.mins,
      span = (b) => (b.from === b.to ? b.from.date : `${b.from.date} to ${b.to.date}`);
    return (
      `<p class="meta">${POS_NOTE} Runs count only the games I saw. Click any name for the player's page.</p>` +
      `<h3>Most seen in each position</h3><div class="lb-grid">` +
      POS_JOBS.map(([t, codes, icon]) => board(t, icon, d.at(codes).map((p) => ({ name: p.name, v: p.g, sub: `${p.starts} start${p.starts === 1 ? "" : "s"}` })), "games")).join("") +
      `</div><h3>Goalkeepers</h3><div class="lb-grid">` +
      board("Most clean sheets", "🧤", by(d.keepers, (p) => p.clean, (p) => -p.g).map((p) => ({ name: p.name, v: p.clean, sub: `in ${games(p.g)}` })), "") +
      board("Longest without conceding", "🔒", by(d.keepers, (p) => p.best.mins).map((p) => ({ name: p.name, v: p.best.mins, label: `${p.best.mins} mins`, sub: p.best.from ? span(p.best) : "" })), "") +
      board("Fewest conceded per 90 minutes (10+ games)", "🛡️", by(keep10, (p) => -per90(p)).map((p) => ({ name: p.name, v: 1, label: per90(p).toFixed(2), sub: `${p.conceded} in ${games(p.g)}` })), "") +
      board("Best clean sheet rate (10+ games)", "🏆", by(keep10, (p) => p.clean / p.g).map((p) => ({ name: p.name, v: p.clean / p.g, label: pct(p.clean, p.g), sub: `${p.clean} in ${games(p.g)}` })), "") +
      `</div><h3>Top scorers by position</h3><div class="lb-grid">` +
      scorers("Top scoring defenders", "🧱", inGroup("Defenders")) +
      scorers("Top scoring midfielders", "⚙️", inGroup("Midfielders")) +
      scorers("Top scoring wingers", "🪽", d.at("LW RW WG")) +
      scorers("Top scoring strikers", "🎯", d.at("ST FW")) +
      `</div><h3>Partnerships</h3><div class="lb-grid">` +
      pairBoard("Centre backs: most starts together", "🤝", d.cb.map((r) => ({ name: r.name, v: r.g, sub: wdl(r) })), "") +
      pairBoard("Centre backs: most clean sheets", "🧤", by(d.cb, (r) => r.clean, (r) => -r.g).map((r) => ({ name: r.name, v: r.clean, sub: `in ${games(r.g)}` })), "") +
      pairBoard("Centre backs: best win rate (10+ starts)", "🏆", by(d.cb.filter((r) => r.g >= 10), (r) => r.pct, (r) => r.g).map((r) => ({ name: r.name, v: r.pct, label: pct(r.w, r.g), sub: wdl(r) })), "") +
      pairBoard("Strikers: most starts together", "🤝", d.st.map((r) => ({ name: r.name, v: r.g, sub: wdl(r) })), "") +
      pairBoard("Strikers: most goals between them", "⚽", by(d.st, (r) => r.goals, (r) => -r.g).map((r) => ({ name: r.name, v: r.goals, sub: `in ${games(r.g)} together` })), "") +
      pairBoard("Strikers: best win rate (5+ starts)", "🏆", by(d.st.filter((r) => r.g >= 5), (r) => r.pct, (r) => r.g).map((r) => ({ name: r.name, v: r.pct, label: pct(r.w, r.g), sub: wdl(r) })), "") +
      `</div><h3>Most cards</h3><div class="lb-grid">` +
      booked("Defenders", "🟨", inGroup("Defenders")) +
      booked("Midfielders", "🟨", inGroup("Midfielders")) +
      booked("Forwards", "🟨", inGroup("Forwards")) +
      booked("Goalkeepers", "🟨", d.keepers) +
      `</div>`
    );
  }
  // ---- Records > Scorelines: a square for every score, filled in once it has been seen. "cov" is Coventry's
  // first-team games with Coventry's goals first; "all" is every game, home goals first. The grid grows by
  // itself when a side scores more than ever before.
  let slMode = "cov",
    slPick = "";
  function scoreGrid() {
    let cov = slMode === "cov",
      games = cov ? seniorAsc : chrono,
      key = (m) => (cov ? `${+m.cg}-${+m.og}` : `${+m.hs}-${+m.as}`),
      seen = group(games, key),
      size = Math.max(...chrono.flatMap((m) => [+m.hs, +m.as])) + 1,
      nums = [...Array(size).keys()],
      show = (k) => k.replace("-", "–"),
      kind = (a, b) => (!cov ? "A" : a > b ? "W" : a < b ? "L" : "D"),
      step = (n) => (n >= 20 ? 4 : n >= 10 ? 3 : n >= 3 ? 2 : 1),
      byCount = [...seen].sort((a, b) => b[1].length - a[1].length),
      once = byCount.filter(([, ms]) => ms.length === 1).length,
      // the score that was new to me most recently
      [newKey, newMs] = [...seen].sort((a, b) => byDate(b[1][0], a[1][0]))[0],
      missing = nums
        .flatMap((a) => nums.map((b) => [a, b]))
        .filter(([a, b]) => !seen.has(`${a}-${b}`))
        .sort((x, y) => x[0] + x[1] - y[0] - y[1] || y[0] - x[0]),
      few = missing.length ? missing[0][0] + missing[0][1] : 0,
      picked = seen.get(slPick),
      row = (m) =>
        `<a class="pm-row ${m.cov ? m.wdl : ""}" href="#${m.id}"><span class="pm-date">${E(nice(m.iso))}${pcam(m)}<span class="sub">${E(compLabel(m))}</span></span><span class="pm-t mh">${E(m.home)}${crest(m.home)}</span><span class="pm-score">${m.hs}–${m.as}</span><span class="pm-t">${crest(m.away)}${E(m.away)}</span><span class="pm-role"><span class="sub">${E(m.stadium)}</span>${m.cov ? `<span class="chip ${m.wdl}">${m.wdl}</span>` : ""}</span></a>`,
      cell = (a, b) => {
        let k = `${a}-${b}`,
          n = seen.get(k)?.length || 0;
        return n
          ? `<button class="sl-c ${kind(a, b)}${step(n)}" data-sl="${k}" aria-pressed="${slPick === k}" aria-label="${a}–${b}, seen ${n === 1 ? "once" : n + " times"}" title="${a}–${b}: ${plural(n, "game")}"><b>${a}–${b}</b><span>${n}</span></button>`
          : `<span class="sl-c none" title="${a}–${b}: never seen"><b>${a}–${b}</b></span>`;
      },
      keys = cov
        ? [["W", "Coventry won"], ["D", "Drawn"], ["L", "Coventry lost"]]
        : [["A", "Seen"]];
    return (
      `<div class="tabs"><button data-slmode="cov" class="${cov ? "on" : ""}" aria-pressed="${cov}">Coventry games</button><button data-slmode="all" class="${cov ? "" : "on"}" aria-pressed="${!cov}">Every game I've seen</button></div>` +
      statCards([
        [`${seen.size} of ${size * size}`, "Scores seen", "✅", `up to ${size - 1}–${size - 1}, from ${plural(games.length, "game")}`],
        [show(byCount[0][0]), "Seen most", "🔁", `${byCount[0][1].length} times`],
        [once, "Seen only once", "💎", "the rare ones"],
        [show(newKey), "Newest score", "🆕", `first seen: ${mlink(newMs[0])}, ${E(nice(newMs[0].iso))}`],
      ]) +
      `<p class="meta">${cov ? "Coventry's goals come first, home or away. First-team games, friendlies included." : "The home side's goals come first. Youth games and games without Coventry are included."} Extra time counts, penalty shootouts don't.</p>` +
      `<div class="sl-wrap"><div class="sl-top">${cov ? "Opponent's goals" : "Away goals"} →</div><div class="sl-side">${cov ? "Coventry's goals" : "Home goals"} →</div><div class="sl-grid" style="grid-template-columns:20px repeat(${size},minmax(0,1fr))"><i></i>${nums.map((b) => `<i>${b}</i>`).join("")}${nums.map((a) => `<i>${a}</i>${nums.map((b) => cell(a, b)).join("")}`).join("")}</div></div>` +
      `<div class="sl-key">${keys.map(([c, l]) => `<span>${[1, 2, 3, 4].map((x) => `<i class="${c}${x}"></i>`).join("")}${l}</span>`).join("")}<span><i class="none"></i>Never seen</span><span>Darker means more games: 1–2, 3–9, 10–19, 20 or more</span></div>` +
      `<div id="slGames">${
        picked
          ? `<h3 class="sec">${show(slPick)}: ${plural(picked.length, "game")}</h3><div class="pm-list">${[...picked].reverse().map(row).join("")}</div>`
          : `<p class="sl-tip">Choose any coloured score to see its games.</p>`
      }</div>` +
      (missing.length
        ? `<h3 class="sec">Still waiting for</h3><p>The lowest-scoring ${missing.filter(([a, b]) => a + b === few).length === 1 ? "game" : "games"} I've never seen: <b>${missing.filter(([a, b]) => a + b === few).map(([a, b]) => `${a}–${b}`).join(", ")}</b>. After that: ${missing.filter(([a, b]) => a + b > few).slice(0, 8).map(([a, b]) => `${a}–${b}`).join(", ")}.</p>`
        : "")
    );
  }
  // ---- Records > Teams: podium leaderboards
  function badge(team) {
    return crest(team, "tb");
    let t = TEAMS.find((x) => x.team === team);
    if (t?.cc && t.cc !== "ENG") return `<span class="tbadge">${flag(t.cc)}</span>`;
    let ini =
        team
          .replace(/\b(FC|AFC|CF|SC)\b/g, "")
          .trim()
          .split(/\s+/)
          .map((w) => w[0])
          .join("")
          .slice(0, 3)
          .toUpperCase() || team.slice(0, 2).toUpperCase(),
      h = [...team].reduce((x, c) => (x * 31 + c.charCodeAt(0)) % 360, 11);
    return `<span class="av tav" style="background:hsl(${h},40%,42%)">${E(ini)}</span>`;
  }
  function teamBoard(title, icon, rows, unit) {
    rows = rows.filter((r) => r.v !== undefined && r.v !== null).slice(0, 10);
    if (!rows.length) return "";
    let pod = [rows[1], rows[0], rows[2]]
      .map((r, i) =>
        r
          ? `<div class="pod p${[2, 1, 3][i]}">${badge(r.name)}<div class="pos">${[2, 1, 3][i]}</div><div class="pname">${teamLink(r.name)}</div><div class="pval">${r.label ?? r.v}</div><div class="sub">${r.sub ?? unit}</div></div>`
          : "<div></div>",
      )
      .join("");
    return `<section class="lb"><h3><span class="rico">${icon}</span>${title}</h3><div class="podium">${pod}</div>${
      rows.length > 3
        ? `<ol class="lb-rest">${rows
            .slice(3)
            .map(
              (r, i) =>
                `<li><span class="rk">${i + 4}</span>${badge(r.name)}<span>${teamLink(r.name)}${r.sub ? ` <span class="sub">${r.sub}</span>` : ""}</span><b>${r.label ?? r.v}</b></li>`,
            )
            .join("")}</ol>`
        : ""
    }</section>`;
  }
  function teamRecords() {
    let rec = (o) => `W${o.w} D${o.d} L${o.l}`,
      byName = (a, b) => a.t.localeCompare(b.t),
      ops = opponents.map((o) => {
        let run = 0,
          bestRun = 0,
          win = null,
          loss = null;
        for (let m of o.ms) {
          run = m.wdl === "L" ? 0 : run + 1;
          bestRun = Math.max(bestRun, run);
          let mg = covMargin(m);
          if (mg > 0 && (!win || mg >= covMargin(win))) win = m;
          if (mg < 0 && (!loss || mg <= covMargin(loss))) loss = m;
        }
        return { ...o, bestRun, win, loss };
      }),
      R = (o, v, extra = {}) => ({ name: o.t, v, ...extra }),
      min3 = ops.filter((o) => o.g >= 3),
      score = (m) => `${E(m.home)} ${m.hs}–${m.as} ${E(m.away)}`,
      players = TEAMS.filter((t) => t.team !== "Coventry City")
        .map((t) => ({ t: t.team, n: teamPlayers(t.team).length, apps: t.apps }))
        .sort((a, b) => b.n - a.n || byName(a, b));
    return (
      `<p class="meta">Coventry first-team games. Click any team for its tile on the Teams tab.</p>` +
      `<h3>Head to head</h3><div class="lb-grid">` +
      teamBoard(
        "Most played opponents",
        "⚔️",
        [...ops].sort((a, b) => b.g - a.g || byName(a, b)).map((o) => R(o, o.g, { sub: rec(o) })),
        "games",
      ) +
      teamBoard(
        "Longest unbeaten run against",
        "🔥",
        [...ops]
          .sort((a, b) => b.bestRun - a.bestRun || b.g - a.g || byName(a, b))
          .map((o) => R(o, o.bestRun, { sub: `in a row · ${rec(o)}` })),
        "games",
      ) +
      teamBoard(
        "Best win rate (3+ games)",
        "🏆",
        [...min3]
          .sort((a, b) => b.pct - a.pct || b.g - a.g || byName(a, b))
          .map((o) => R(o, o.pct, { label: pct(o.w, o.g), sub: rec(o) })),
        "",
      ) +
      teamBoard(
        "Worst win rate (3+ games)",
        "💔",
        [...min3]
          .sort((a, b) => a.pct - b.pct || b.l - a.l || byName(a, b))
          .map((o) => R(o, o.pct, { label: pct(o.w, o.g), sub: rec(o) })),
        "",
      ) +
      teamBoard(
        "Most wins against",
        "✅",
        [...ops]
          .sort((a, b) => b.w - a.w || a.g - b.g || byName(a, b))
          .map((o) => R(o, o.w, { sub: `from ${o.g} games` })),
        "wins",
      ) +
      teamBoard(
        "Most defeats against",
        "❌",
        [...ops]
          .sort((a, b) => b.l - a.l || a.g - b.g || byName(a, b))
          .map((o) => R(o, o.l, { sub: `from ${o.g} games` })),
        "defeats",
      ) +
      `</div><h3>Goals</h3><div class="lb-grid">` +
      teamBoard(
        "Most goals scored against",
        "⚽",
        [...ops]
          .sort((a, b) => b.gf - a.gf || byName(a, b))
          .map((o) => R(o, o.gf, { sub: `in ${o.g} games` })),
        "goals",
      ) +
      teamBoard(
        "Most goals conceded against",
        "🥅",
        [...ops]
          .sort((a, b) => b.ga - a.ga || byName(a, b))
          .map((o) => R(o, o.ga, { sub: `in ${o.g} games` })),
        "goals",
      ) +
      teamBoard(
        "Biggest win against each team",
        "💪",
        ops
          .filter((o) => o.win)
          .sort((a, b) => covMargin(b.win) - covMargin(a.win) || +b.win.cg - +a.win.cg)
          .map((o) =>
            R(o, covMargin(o.win), {
              label: `${o.win.cg}–${o.win.og}`,
              sub: `<a href="#${o.win.id}">${E(o.win.date)}</a>`,
            }),
          ),
        "",
      ) +
      teamBoard(
        "Heaviest defeat by each team",
        "😩",
        ops
          .filter((o) => o.loss)
          .sort((a, b) => covMargin(a.loss) - covMargin(b.loss) || +b.loss.og - +a.loss.og)
          .map((o) =>
            R(o, covMargin(o.loss), {
              label: `${o.loss.cg}–${o.loss.og}`,
              sub: `<a href="#${o.loss.id}">${E(o.loss.date)}</a>`,
            }),
          ),
        "",
      ) +
      `</div><h3>Seen most</h3><div class="lb-grid">` +
      teamBoard(
        "Most different players seen",
        "👥",
        players.map((x) => ({ name: x.t, v: x.n, sub: `in ${x.apps} games` })),
        "players",
      ) +
      teamBoard(
        "Most seen teams (any game)",
        "👀",
        TEAMS.filter((t) => t.team !== "Coventry City")
          .sort((a, b) => b.apps - a.apps || a.team.localeCompare(b.team))
          .map((t) => ({ name: t.team, v: t.apps, sub: t.league })),
        "games",
      ) +
      `</div><h3>Every opponent</h3>` +
      T(
        ["Opponent", ...RECORD_HEAD.slice(1)],
        [...opponents].sort((a, b) => b.g - a.g || a.t.localeCompare(b.t)).map(teamRow),
      )
    );
  }
  $("records").addEventListener("click", (e) => {
    let t = e.target.closest("[data-teamlink]");
    if (!t) return;
    go({ v: "teams", q: t.dataset.teamlink });
  });
  function records(v = "headline") {
    let wins = senior.filter((m) => m.wdl === "W"),
      losses = senior.filter((m) => m.wdl === "L"),
      big = [...wins].sort((a, b) => +b.cg - +b.og - (+a.cg - +a.og))[0],
      loss = [...losses].sort((a, b) => +b.og - +b.cg - (+a.og - +a.cg))[0],
      high = [...senior].sort((a, b) => +b.hs + +b.as - (+a.hs + +a.as))[0],
      ahi = [...senior].sort((a, b) => +b.attendance - +a.attendance)[0],
      alo = [...senior].filter((m) => +m.attendance).sort((a, b) => +a.attendance - +b.attendance)[0],
      top = [...DB.players].sort((a, b) => played(b) - played(a))[0],
      tg = [...DB.players].sort((a, b) => b.goals.length - a.goals.length)[0];
    if (v === "headline")
      $("recordBody").innerHTML =
        '<div class="records">' +
        [
          [
            "Biggest win",
            big,
            `${big.home} ${big.hs}–${big.as} ${big.away}`,
            `${big.date} · ${big.competition}`,
          ],
          [
            "Biggest loss",
            loss,
            `${loss.home} ${loss.hs}–${loss.as} ${loss.away}`,
            `${loss.date} · ${loss.competition}`,
          ],
          [
            "Highest scoring",
            high,
            `${high.home} ${high.hs}–${high.as} ${high.away}`,
            `${high.date} · ${high.competition}`,
          ],
          [
            "Highest attendance",
            ahi,
            Number(ahi.attendance).toLocaleString(),
            `${ahi.home} v ${ahi.away}<br>${ahi.stadium} · ${ahi.date}`,
          ],
          [
            "Lowest attendance",
            alo,
            Number(alo.attendance).toLocaleString(),
            `${alo.home} v ${alo.away}<br>${alo.stadium} · ${alo.date}`,
          ],
          ["Most watched player", null, top.name, `${played(top)} games played`],
          ["Most goals witnessed", null, tg.name, `${tg.goals.length} goals`],
        ]
          .map(
            (x) =>
              `<div class="record"><h3>${x[0]}</h3><p>${x[1] ? `<a href="#${x[1].id}">${E(x[2])}</a>` : E(x[2])}<span class="meta">${x[3]}</span></p></div>`,
          )
          .join("") +
        "</div>";
    else if (v === "players") $("recordBody").innerHTML = playerRecords();
    else if (v === "managers") $("recordBody").innerHTML = managerRecords();
    else if (v === "referees") $("recordBody").innerHTML = refereeRecords();
    else if (v === "positions") $("recordBody").innerHTML = posRecords();
    else if (v === "competitions") $("recordBody").innerHTML = compRecords();
    else if (v === "scorelines") $("recordBody").innerHTML = scoreGrid();
    else $("recordBody").innerHTML = moreRecords(v);
    if (v === "headline") $("recordBody").innerHTML += headlineExtra();
    onTab($("records"), "data-r", v);
    sort($("recordBody"));
    decorate($("recordBody"));
  }
  // ---- Extra Records and Statistics tabs, all worked out from DB.matches ----
  const byDate = (a, b) => (a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : a.id < b.id ? -1 : 1);
  const chrono = [...DB.matches].sort(byDate),
    seniorAsc = chrono.filter((m) => m.category === "Coventry City game"),
    country = (m) =>
      String(m.location || "")
        .split(",")
        .pop()
        .trim() || "Unknown",
    num = (x) => Number(x || 0).toLocaleString(),
    line = (m) => `${m.home} ${m.hs}–${m.as} ${m.away}`,
    mlink = (m, t) => (m ? `<a href="#${m.id}">${E(t ?? line(m))}</a>` : "—"),
    pct = (a, b) => (b ? Math.round((100 * a) / b) + "%" : "—");
  // item with the highest score (the most recent one wins ties, as on the Headline tab)
  function best(list, score, filter = () => true) {
    let top = null,
      s = -Infinity;
    for (let x of list) if (filter(x) && score(x) >= s) ((s = score(x)), (top = x));
    return top;
  }
  // (function declarations, not consts: Other Games draws before this point in start())
  function isIntlComp(c) {
    return /UEFA|Olympic|Friendl|International|World Cup|Euro|Nations|Champions League|Super Cup/i.test(c);
  }
  function matchCountry(m) {
    return (
      String(m.location || "")
        .split(",")
        .pop()
        .trim() || "Unknown"
    );
  }
  // competition names grouped the way the workbook's Competition Analysis does
  function compName(m) {
    let c = String(m.competition || "");
    c = { "League Cup": "EFL Cup", "Football League Trophy": "EFL Trophy" }[c] || c;
    if (/play-?off/i.test(m.round || "") && ["Championship", "League One", "League Two"].includes(c))
      c += " Play-offs";
    return c;
  }
  const dayNo = (m) => Date.parse(m.iso) / 864e5;
  function tally(ms) {
    let r = { g: ms.length, w: 0, d: 0, l: 0, gf: 0, ga: 0 };
    ms.forEach((m) => {
      r[m.wdl === "W" ? "w" : m.wdl === "D" ? "d" : "l"]++;
      r.gf += +m.cg;
      r.ga += +m.og;
    });
    r.pct = r.g ? r.w / r.g : 0;
    return r;
  }
  function group(ms, key) {
    let g = new Map();
    ms.forEach((m) => {
      let k = key(m);
      if (!g.has(k)) g.set(k, []);
      g.get(k).push(m);
    });
    return g;
  }
  function cards(list) {
    return (
      '<div class="records">' +
      list
        .filter((x) => x[1] !== null && x[1] !== undefined)
        .map(
          (x) =>
            `<div class="record"><h3>${x[0]}</h3><p>${x[1]}<span class="meta">${x[2] || ""}</span></p></div>`,
        )
        .join("") +
      "</div>"
    );
  }
  const when = (m) => `${E(m.date)} · ${compLink(m)}`;
  const matchCard = (title, m, extra) => [
    title,
    m ? mlink(m) : null,
    m ? (extra ? extra + " · " : "") + when(m) : "",
  ];
  const covMargin = (m) => +m.cg - +m.og;
  const opponents = [...group(seniorAsc, (m) => m.opponent)].map(([t, ms]) => ({ t, ms, ...tally(ms) }));
  const seasonRows = seasons.map((s) => ({ s, ...tally(senior.filter((m) => m.season === s)) }));
  const teamRow = (o) =>
    `<tr><td>${E(o.t)}</td><td>${o.g}</td><td>${o.w}</td><td>${o.d}</td><td>${o.l}</td><td>${o.gf}</td><td>${o.ga}</td><td>${pct(o.w, o.g)}</td></tr>`;
  const RECORD_HEAD = ["", "Games", "W", "D", "L", "GF", "GA", "Win %"];

  function moreRecords(v) {
    if (v === "matches") {
      let wins = seniorAsc.filter((m) => m.wdl === "W"),
        top10 = [...wins].sort((a, b) => covMargin(b) - covMargin(a) || +b.cg - +a.cg).slice(0, 10),
        losses = seniorAsc.filter((m) => m.wdl === "L"),
        worst10 = [...losses].sort((a, b) => covMargin(a) - covMargin(b) || +b.og - +a.og).slice(0, 10);
      return (
        cards([
          matchCard(
            "Biggest home win",
            best(wins, covMargin, (m) => place(m) === "home"),
          ),
          matchCard(
            "Biggest away win",
            best(wins, covMargin, (m) => place(m) === "away"),
          ),
          matchCard(
            "Heaviest defeat",
            best(
              seniorAsc,
              (m) => -covMargin(m),
              (m) => m.wdl === "L",
            ),
          ),
          matchCard(
            "Highest-scoring game",
            best(seniorAsc, (m) => +m.hs + +m.as),
          ),
          matchCard(
            "Highest-scoring draw",
            best(
              seniorAsc,
              (m) => +m.hs,
              (m) => m.wdl === "D",
            ),
          ),
          matchCard(
            "Most Coventry goals",
            best(seniorAsc, (m) => +m.cg),
          ),
          matchCard(
            "Longest trip (any game)",
            best(chrono, (m) => +m.miles),
            num(best(chrono, (m) => +m.miles)?.miles) + " miles round trip",
          ),
          matchCard(
            "Biggest crowd (any game)",
            best(chrono, (m) => +m.attendance),
            num(best(chrono, (m) => +m.attendance)?.attendance),
          ),
          matchCard(
            "Most cards in a game",
            best(seniorAsc, (m) => m.events.filter((e) => e.icon !== "⚽").length),
            best(seniorAsc, (m) => m.events.filter((e) => e.icon !== "⚽").length)?.events.filter(
              (e) => e.icon !== "⚽",
            ).length + " cards",
          ),
        ]) +
        "<h3>Ten biggest wins</h3>" +
        T(
          ["Date", "Match", "Competition", "Margin"],
          top10.map(
            (m) =>
              `<tr><td>${E(m.date)}</td><td>${mlink(m)}</td><td>${compLink(m)}</td><td>+${covMargin(m)}</td></tr>`,
          ),
        ) +
        "<h3>Ten biggest defeats</h3>" +
        T(
          ["Date", "Match", "Competition", "Margin"],
          worst10.map(
            (m) =>
              `<tr><td>${E(m.date)}</td><td>${mlink(m)}</td><td>${compLink(m)}</td><td>${covMargin(m)}</td></tr>`,
          ),
        )
      );
    }
    if (v === "teams") return teamRecords();
    if (v === "grounds") {
      let g = [...group(chrono, (m) => m.stadium)].map(([s, ms]) => ({ s, ms, n: ms.length })),
        away = [
          ...group(
            seniorAsc.filter((m) => place(m) === "away"),
            (m) => m.stadium,
          ),
        ].map(([s, ms]) => ({ s, ms, n: ms.length })),
        mv = best(g, (x) => x.n),
        ma = best(away, (x) => x.n),
        newest = best(g, (x) => dayNo(x.ms[0])),
        gaps = g.flatMap((x) =>
          x.ms.slice(1).map((m, i) => ({ s: x.s, a: x.ms[i], b: m, d: dayNo(m) - dayNo(x.ms[i]) })),
        ),
        gap = best(gaps, (x) => x.d),
        miles = chrono.reduce((a, m) => a + +m.miles, 0),
        crowd = best(g, (x) => Math.max(...x.ms.map((m) => +m.attendance || 0))),
        countries = new Set(chrono.map(country));
      return (
        cards([
          ["Grounds visited", g.length, `in ${countries.size} countries`],
          ["Estimated miles travelled", num(miles), `round trips for all ${chrono.length} games (estimate)`],
          [
            "Longest gap between visits",
            gap && gLink(gap.s),
            gap && `${num(gap.d)} days · ${mlink(gap.a, gap.a.date)} to ${mlink(gap.b, gap.b.date)}`,
          ],
          ["Most visited ground", gLink(mv.s), `${mv.n} games`],
          ["Most visited away ground", ma && gLink(ma.s), ma && `${ma.n} Coventry away games`],
          ["Newest ground", gLink(newest.s), `first visit ${mlink(newest.ms[0], newest.ms[0].date)}`],
          ["First ground", gLink(chrono[0].stadium), mlink(chrono[0], chrono[0].date)],
          [
            "Biggest crowd at a ground",
            gLink(crowd.s),
            num(Math.max(...crowd.ms.map((m) => +m.attendance || 0))),
          ],
        ]) +
        "<h3>Every ground</h3>" +
        T(
          ["Ground", "Location", "Games", "First visit", "Last visit"],
          [...g]
            .sort((a, b) => b.n - a.n || a.s.localeCompare(b.s))
            .map(
              (x) =>
                `<tr><td>${gLink(x.s)}</td><td>${E(x.ms[0].location)}</td><td>${x.n}</td><td>${mlink(x.ms[0], x.ms[0].date)}</td><td>${mlink(x.ms[x.n - 1], x.ms[x.n - 1].date)}</td></tr>`,
            ),
        )
      );
    }
    if (v === "seasons") {
      let full = seasonRows.filter((r) => r.g >= 10),
        mg = best(seasonRows, (r) => r.g),
        mw = best(seasonRows, (r) => r.w),
        bp = best(full, (r) => r.pct),
        mgf = best(seasonRows, (r) => r.gf),
        ml = best(seasonRows, (r) => r.l),
        lc = best(full, (r) => -r.ga / r.g);
      return (
        cards([
          ["Most games in a season", mg.s, `${mg.g} games`],
          ["Most wins in a season", mw.s, `${mw.w} wins from ${mw.g}`],
          ["Best win rate (10+ games)", bp && bp.s, bp && `${pct(bp.w, bp.g)} · W${bp.w} D${bp.d} L${bp.l}`],
          ["Most Coventry goals seen", mgf.s, `${mgf.gf} goals in ${mgf.g} games`],
          ["Meanest defence (10+ games)", lc && lc.s, lc && `${lc.ga} conceded in ${lc.g} games`],
          ["Most defeats in a season", ml.s, `${ml.l} defeats from ${ml.g}`],
        ]) +
        "<h3>Season by season</h3>" +
        T(
          ["Season", ...RECORD_HEAD.slice(1)],
          seasonRows.map((r) => teamRow({ ...r, t: r.s })),
        )
      );
    }
    if (v === "milestones") {
      let rows = [],
        add = (label, m) => m && rows.push([label, m]);
      [1, 50, 100, 150, 200, 250, 300, 350, 400, 450, 500].forEach((n) =>
        add(`${n === 1 ? "First" : n + "th"} match (any game)`, chrono[n - 1]),
      );
      [1, 50, 100, 150, 200, 250, 300, 350, 400].forEach((n) =>
        add(`${n === 1 ? "First" : n + "th"} Coventry senior match`, seniorAsc[n - 1]),
      );
      add(
        "First Coventry away game",
        seniorAsc.find((m) => place(m) === "away"),
      );
      add(
        "First Coventry win",
        seniorAsc.find((m) => m.wdl === "W"),
      );
      add(
        "First game abroad",
        chrono.find((m) => !["England", "Wales", "Scotland"].includes(country(m))),
      );
      add(
        "First youth game",
        chrono.find((m) => m.category === "Coventry Youth"),
      );
      let goals = 0;
      const marks = [1, 100, 250, 500, 750, 1000];
      seniorAsc.forEach((m) => {
        let before = goals;
        goals += +m.cg;
        marks
          .filter((k) => before < k && goals >= k)
          .forEach((k) => add(`${k === 1 ? "First" : k + "th"} Coventry goal seen`, m));
      });
      let seenG = new Set();
      chrono.forEach((m) => {
        if (seenG.has(m.stadium)) return;
        seenG.add(m.stadium);
        if ([25, 50, 75, 100, 125, 150].includes(seenG.size)) add(`${seenG.size}th different ground (${E(m.stadium)})`, m);
      });
      rows.sort((a, b) => byDate(a[1], b[1]));
      let [top, bottom] = milestonesTop().split("\u0000");
      return (
        top +
        T(
          ["Milestone", "Date", "Match", "Competition"],
          rows.map(
            ([l, m]) =>
              `<tr><td>${l}</td><td>${E(m.date)}</td><td>${mlink(m)}</td><td>${compLink(m)}</td></tr>`,
          ),
        ) +
        bottom
      );
    }
    return "";
  }

  function goalCards() {
    let ev = [];
    seniorAsc.forEach((m) =>
      m.events
        .filter((e) => e.icon === "⚽")
        .forEach((e) => ev.push({ ...e, m, cov: e.team === "Coventry City" })),
    );
    let cov = ev.filter((e) => e.cov),
      opp = ev.filter((e) => !e.cov),
      timed = ev.filter((e) => e.min !== ""),
      fastMk = Math.min(...timed.map((e) => mk(e.min))),
      lateMk = Math.max(...timed.map((e) => mk(e.min))),
      fast = timed.filter((e) => mk(e.min) === fastMk),
      late = timed.filter((e) => mk(e.min) === lateMk),
      hauls = [
        ...group(
          ev.filter((e) => !e.og),
          (e) => e.m.id + "|" + e.player,
        ),
      ].map(([k, a]) => ({ a, n: a.length })),
      haul = best(hauls, (x) => x.n),
      who = (e) => `${E(e.player)} (${E(e.team)}) · ${mlink(e.m, e.m.date)}`;
    return (
      `<p class="meta">Coventry senior games only, as in the workbook's Goal Analysis.</p>` +
      cards([
        ["Goals seen", ev.length, `${cov.length} Coventry · ${opp.length} opposition`],
        [
          "Penalties",
          ev.filter((e) => e.pen).length,
          `${cov.filter((e) => e.pen).length} Coventry · ${opp.filter((e) => e.pen).length} opposition`,
        ],
        [
          "Own goals",
          ev.filter((e) => e.og).length,
          `${cov.filter((e) => e.og).length} in Coventry's favour · ${opp.filter((e) => e.og).length} in the opposition's`,
        ],
        [
          "Fastest goal",
          fast.length ? `${E(fast[0].min)}′${fast.length > 1 ? ` (${fast.length} goals)` : ""}` : null,
          fast.map(who).join("<br>"),
        ],
        [
          "Latest goal",
          late.length ? `${E(late[0].min)}′${late.length > 1 ? ` (${late.length} goals)` : ""}` : null,
          late.map(who).join("<br>"),
        ],
        [
          "Most goals by one player in a game",
          haul && `${E(haul.a[0].player)} — ${haul.n}`,
          haul && mlink(haul.a[0].m),
        ],
      ]) +
      "<h3>Scorers (all games attended)</h3>"
    );
  }
  function moreStats(v) {
    if (v === "competitions") {
      // every competition name links to its own page (Coventry senior only / all games toggle there)
      let cl = (ms) => compLink(ms[0], cKey(ms[0])),
        sen = [...group(seniorAsc, cKey)],
        all = [...group(chrono, cKey)].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
      return (
        `<p class="meta">Click a competition to open its page, with every game I've seen in it.</p>` +
        chart(
          "Coventry record by competition",
          sen
            .map(([c, ms]) => ({ ...wdlRow(c, tally(ms)), html: cl(ms) }))
            .sort((a, b) => b.parts.reduce((x, p) => x + p[1], 0) - a.parts.reduce((x, p) => x + p[1], 0)),
          { legend: wdlLegend() },
        ) +
        T(
          ["Competition", ...RECORD_HEAD.slice(1)],
          sen
            .map(([c, ms]) => ({ t: c, ms, ...tally(ms) }))
            .sort((a, b) => b.g - a.g)
            .map((o) => teamRow(o).replace(`<td>${E(o.t)}</td>`, `<td>${cl(o.ms)}</td>`)),
        ) +
        `<h3>Every competition I've seen (all games)</h3>` +
        T(
          ["Competition", "Games", "Coventry first-team", "Other games", "Countries", "Goals", "Latest"],
          all.map(([c, ms]) => {
            let cv = ms.filter((m) => m.category === "Coventry City game").length;
            return `<tr><td>${cl(ms)}</td><td>${ms.length}</td><td>${cv}</td><td>${ms.length - cv}</td><td>${E([...new Set(ms.map(matchCountry))].join(", "))}</td><td>${ms.reduce((a, m) => a + +m.hs + +m.as, 0)}</td><td>${mlink(ms[ms.length - 1], ms[ms.length - 1].date)}</td></tr>`;
          }),
        )
      );
    }
    if (v === "grounds") {
      let g = [...group(chrono, (m) => m.stadium)].map(([s, ms]) => {
        let cov = ms.filter((m) => m.category === "Coventry City game"),
          t = tally(cov),
          att = ms.filter((m) => +m.attendance);
        return `<tr><td>${E(s)}</td><td>${E(country(ms[0]))}</td><td>${ms.length}</td><td>${cov.length ? `${t.w}-${t.d}-${t.l}` : "—"}</td><td>${ms.reduce((a, m) => a + +m.hs + +m.as, 0)}</td><td>${att.length ? num(Math.round(att.reduce((a, m) => a + +m.attendance, 0) / att.length)) : "—"}</td><td>${num(ms[0].miles)}</td></tr>`;
      });
      return T(
        ["Ground", "Country", "Games", "Coventry W-D-L", "Goals seen", "Avg crowd", "Round trip (miles)"],
        g,
      );
    }
    if (v === "other") {
      let o = chrono.filter((m) => m.category === "Other"),
        goals = o.reduce((a, m) => a + +m.hs + +m.as, 0),
        byC = [...group(o, country)];
      return (
        `<div class="cards">${[
          [o.length, "Other games"],
          [byC.length, "Countries"],
          [new Set(o.map((m) => m.stadium)).size, "Grounds"],
          [goals, "Goals seen"],
          [o.length ? (goals / o.length).toFixed(2) : "—", "Goals per game"],
        ]
          .map((x) => `<div class="card"><div class="big">${x[0]}</div>${x[1]}</div>`)
          .join("")}</div>` +
        T(
          ["Country", "Games", "Grounds", "Goals", "Competitions", "Latest"],
          byC
            .sort((a, b) => b[1].length - a[1].length)
            .map(
              ([c, ms]) =>
                `<tr><td>${flag(ms[0].hc)}${E(c)}</td><td>${ms.length}</td><td>${new Set(ms.map((m) => m.stadium)).size}</td><td>${ms.reduce((a, m) => a + +m.hs + +m.as, 0)}</td><td>${E([...new Set(ms.map((m) => m.competition))].join(", "))}</td><td>${mlink(ms[ms.length - 1], ms[ms.length - 1].date)}</td></tr>`,
            ),
        )
      );
    }
    return "";
  }
  // highlight the chosen tab button
  function onTab(root, attr, v) {
    root.querySelectorAll(`[${attr}]`).forEach((b) => b.classList.toggle("on", b.getAttribute(attr) === v));
  }
  // ---- Milestones extras: what's coming up next, current runs against the best, and first visits to grounds
  function milestonesTop() {
    let nextMark = (n, marks) => marks.find((k) => k > n),
      steps = (n) => [...[1, 50, 100, 150, 200, 250, 300, 350, 400, 450, 500, 600, 700, 800, 900, 1000]].find((k) => k > n),
      covGoals = seniorAsc.reduce((a, m) => a + +m.cg, 0),
      grounds = new Set(chrono.map((m) => m.stadium)).size,
      done92 = DB.grounds.filter((g) => g.visited).length,
      prog = (icon, label, have, goal, unit, from) => {
        let lo = from ?? 0,
          w = Math.max(3, Math.min(100, (100 * (have - lo)) / (goal - lo)));
        return `<div class="ms-up"><div class="ms-top"><span class="ico">${icon}</span><div><b>${label}</b><div class="sub">${have.toLocaleString()} so far · <b>${(goal - have).toLocaleString()} ${unit}${goal - have === 1 ? "" : "s"} to go</b></div></div></div><div class="pg-bar"><div class="blue" style="width:${w}%"></div></div></div>`;
      },
      prevStep = (n, list) => [...list].reverse().find((k) => k <= n) ?? 0,
      M = [1, 50, 100, 150, 200, 250, 300, 350, 400, 450, 500, 600, 700, 800, 900, 1000],
      G = [1, 100, 250, 500, 750, 1000, 1250, 1500],
      GR = [10, 25, 50, 75, 100, 125, 150, 200],
      C92 = [10, 20, 30, 40, 50, 60, 70, 80, 92],
      ord = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
    let up =
      `<h3 class="sec">Coming up next</h3><div class="ms-ups">` +
      prog("🎟️", `${ord(steps(chrono.length))} game I've been to`, chrono.length, steps(chrono.length), "game", prevStep(chrono.length, M)) +
      prog("🩵", `${ord(steps(seniorAsc.length))} Coventry first-team game`, seniorAsc.length, steps(seniorAsc.length), "game", prevStep(seniorAsc.length, M)) +
      prog("⚽", `${ord(nextMark(covGoals, G))} Coventry goal seen`, covGoals, nextMark(covGoals, G), "goal", prevStep(covGoals, G)) +
      prog("🏟️", `${ord(nextMark(grounds, GR))} different ground`, grounds, nextMark(grounds, GR), "ground", prevStep(grounds, GR)) +
      (done92 < 92 ? prog("🎯", `${nextMark(done92, C92)} of the 92`, done92, nextMark(done92, C92), "ground", prevStep(done92, C92)) : "") +
      `</div>`;
    // runs: the record run, and the run I'm on now (Coventry first-team games I attended, in date order)
    let current = (test) => {
        let n = 0;
        for (let i = seniorAsc.length - 1; i >= 0 && test(seniorAsc[i]); i--) n++;
        return n;
      },
      runs = [
        ["Unbeaten", (m) => m.wdl !== "L"],
        ["Winning", (m) => m.wdl === "W"],
        ["Scoring in", (m) => +m.cg > 0],
        ["Clean sheets", (m) => +m.og === 0],
        ["Without a win", (m) => m.wdl !== "W"],
        ["Losing", (m) => m.wdl === "L"],
        ["Unbeaten at home", (m) => m.wdl !== "L", (m) => place(m) === "home"],
        ["Unbeaten away", (m) => m.wdl !== "L", (m) => place(m) === "away"],
      ].map(([label, test, only]) => {
        let list = only ? seniorAsc.filter(only) : seniorAsc,
          b = streak(list, test),
          n = 0;
        for (let i = list.length - 1; i >= 0 && test(list[i]); i--) n++;
        return { label, b, n, bad: /Without|Losing/.test(label) };
      });
    let runRows = runs
      .map(
        (r) =>
          `<div class="ms-run${r.bad ? " bad" : ""}"><div class="ms-rl"><b>${r.label}</b><span class="sub">${r.b.n ? `record ${r.b.n}: ${mlink(r.b.a, r.b.a.date)} to ${mlink(r.b.b, r.b.b.date)}` : "no run yet"}</span></div><div class="ms-rb"><div class="ms-best" style="width:100%"></div><div class="ms-now" style="width:${r.b.n ? (100 * r.n) / r.b.n : 0}%"></div></div><div class="ms-rn"><b>${r.n}</b> now<br><span class="sub">best ${r.b.n}</span></div></div>`,
      )
      .join("");
    // first visit to each ground, newest first, grouped by year
    let first = {};
    chrono.forEach((m) => (first[m.stadium] ||= m));
    let firsts = Object.values(first).sort(byDate),
      years = {};
    firsts.forEach((m, i) => (years[m.iso.slice(0, 4)] ||= []).push([i + 1, m]));
    let timeline = Object.keys(years)
      .sort()
      .reverse()
      .map(
        (y) =>
          `<div class="ms-year"><div class="ms-y"><b>${y}</b><span class="sub">${years[y].length} new</span></div><div class="ms-gs">${years[y]
            .map(([n, m]) => `<a class="ms-g" href="#${m.id}" title="${EA(line(m))} · ${EA(m.date)}"><span class="ms-n">${n}</span>${E(m.stadium)}<span class="sub">${E(String(m.date).slice(0, 6))}</span></a>`)
            .join("")}</div></div>`,
      )
      .join("");
    return (
      up +
      `<h3 class="sec">Runs: now against the best</h3><p class="sub">Coventry first-team games I attended, in date order. The dark bar is the run I'm on now.</p><div class="ms-runs">${runRows}</div>` +
      `<h3 class="sec">Milestones</h3>`
    ) + "\u0000" + `<h3 class="sec">First visit to each ground (${firsts.length})</h3><div class="ms-tl">${timeline}</div>`;
  }
  // ---- Extra headline records (all from DB.matches / DB.players) ----
  function streak(list, test) {
    let best = { n: 0 },
      cur = [];
    list.forEach((m) => {
      if (test(m)) {
        cur.push(m);
        if (cur.length >= best.n) best = { n: cur.length, a: cur[0], b: m };
      } else cur = [];
    });
    return best;
  }
  // replay a game's goals in minute order; returns Coventry's worst deficit and best lead
  function swing(m) {
    let goals = m.events
        .map((e, i) => ({ e, i }))
        .filter((x) => x.e.icon === "⚽")
        .sort((a, b) => mk(a.e.min) - mk(b.e.min) || a.i - b.i),
      covHome = m.home === "Coventry City",
      c = 0,
      o = 0,
      down = 0,
      up = 0;
    goals.forEach(({ e }) => {
      let forHome = e.team === m.home;
      if (forHome === covHome) c++;
      else o++;
      down = Math.max(down, o - c);
      up = Math.max(up, c - o);
    });
    return { down, up, ok: goals.length === +m.hs + +m.as };
  }
  function headlineExtra() {
    let run = (t) => (t.n ? `${t.n} games` : null),
      span = (t) => (t.n ? `${mlink(t.a, t.a.date)} to ${mlink(t.b, t.b.date)}` : ""),
      unbeaten = streak(seniorAsc, (m) => m.wdl !== "L"),
      winless = streak(seniorAsc, (m) => m.wdl !== "W"),
      wins = streak(seniorAsc, (m) => m.wdl === "W"),
      sw = seniorAsc.map((m) => ({ m, ...swing(m) })).filter((x) => x.ok),
      comeback = best(
        sw,
        (x) => x.down,
        (x) => x.m.wdl === "W" && x.down > 0,
      ),
      rescue = best(
        sw,
        (x) => x.down,
        (x) => x.m.wdl === "D" && x.down > 0,
      ),
      thrown = best(
        sw,
        (x) => x.up,
        (x) => x.m.wdl === "L" && x.up > 0,
      ),
      dropped = best(
        sw,
        (x) => x.up,
        (x) => x.m.wdl === "D" && x.up > 0,
      ),
      comebacks = sw.filter((x) => x.down > 0 && x.m.wdl === "W").length,
      grounds = [...group(seniorAsc, (m) => m.stadium)]
        .map(([s, ms]) => ({ s, ...tally(ms) }))
        .filter((g) => g.g >= 3),
      bestG = best(grounds, (g) => g.pct * 1000 + g.g),
      worstG = best(grounds, (g) => -g.pct * 1000 + g.g),
      apps = best(DB.players, (p) => played(p)),
      scorer = best(DB.players, (p) => p.goals.length),
      tricks = DB.players
        .map((p) => ({ p, n: [...group(p.goals, (g) => g.id)].filter(([, a]) => a.length >= 3).length }))
        .filter((x) => x.n),
      trick = best(tricks, (x) => x.n),
      byId = new Map(DB.matches.map((m) => [m.id, m])),
      spans = DB.players
        .map((p) => {
          let ms = [...new Set([...p.cov, ...p.opp, ...p.goals].map((a) => a.id))]
            .map((i) => byId.get(i))
            .filter(Boolean)
            .sort(byDate);
          return ms.length > 1
            ? { p, a: ms[0], b: ms[ms.length - 1], d: dayNo(ms[ms.length - 1]) - dayNo(ms[0]) }
            : null;
        })
        .filter(Boolean),
      longSpan = best(spans, (x) => x.d),
      firstAway = seniorAsc.find((m) => place(m) === "away"),
      newest = best(
        [...group(chrono, (m) => m.stadium)].map(([s, ms]) => ms[0]),
        (m) => dayNo(m),
      ),
      trip = best(chrono, (m) => +m.miles),
      allSeasons = [...group(chrono, (m) => m.season)].map(([s, ms]) => ({
        s,
        n: ms.length,
        mi: ms.reduce((a, m) => a + +m.miles, 0),
      })),
      milesS = best(allSeasons, (x) => x.mi),
      gamesS = best(allSeasons, (x) => x.n),
      refs = [
        ...group(
          chrono.filter((m) => m.referee),
          (m) => m.referee,
        ),
      ].map(([r, ms]) => ({ r, n: ms.length })),
      ref = best(refs, (x) => x.n),
      covRefs = [
        ...group(
          seniorAsc.filter((m) => m.referee),
          (m) => m.referee,
        ),
      ]
        .map(([r, ms]) => ({ t: r, ...tally(ms) }))
        .filter((x) => x.g >= 5),
      luckyRef = best(covRefs, (x) => x.pct * 1000 + x.g),
      unluckyRef = best(covRefs, (x) => -x.pct * 1000 + x.g),
      rec = (o) => `W${o.w} D${o.d} L${o.l} (${pct(o.w, o.g)} won)`,
      sec = (h, list) => `<h3 style="margin-top:16px">${h}</h3>` + cards(list);
    return (
      sec("Streaks", [
        ["Longest unbeaten run", run(unbeaten), span(unbeaten)],
        ["Longest winning run", run(wins), span(wins)],
        ["Longest run without a win", run(winless), span(winless)],
      ]) +
      sec("Comebacks and collapses", [
        [
          "Biggest comeback win",
          comeback && mlink(comeback.m),
          comeback && `from ${comeback.down} down · ${when(comeback.m)}`,
        ],
        [
          "Biggest comeback draw",
          rescue && mlink(rescue.m),
          rescue && `from ${rescue.down} down · ${when(rescue.m)}`,
        ],
        [
          "Biggest lead lost in a defeat",
          thrown && mlink(thrown.m),
          thrown && `led by ${thrown.up} · ${when(thrown.m)}`,
        ],
        [
          "Biggest lead lost in a draw",
          dropped && mlink(dropped.m),
          dropped && `led by ${dropped.up} · ${when(dropped.m)}`,
        ],
        ["Comeback wins seen", comebacks, "won after being behind"],
      ]) +
      sec("Grounds (Coventry, 3+ games)", [
        ["Luckiest ground", bestG && E(bestG.s), bestG && rec(bestG)],
        ["Unluckiest ground", worstG && E(worstG.s), worstG && rec(worstG)],
      ]) +
      sec("Players", [
        ["Most appearances seen", apps && E(apps.name), apps && `${played(apps)} games played`],
        ["Top scorer seen", scorer && E(scorer.name), scorer && `${scorer.goals.length} goals`],
        [
          "Most hat-tricks seen",
          trick && E(trick.p.name),
          trick && `${trick.n} hat-trick${trick.n > 1 ? "s" : ""}`,
        ],
        [
          "Longest span watching a player",
          longSpan && E(longSpan.p.name),
          longSpan &&
            `${(longSpan.d / 365.25).toFixed(1)} years · ${mlink(longSpan.a, longSpan.a.date)} to ${mlink(longSpan.b, longSpan.b.date)}`,
        ],
      ]) +
      sec("Firsts", [
        ["First game", mlink(chrono[0]), when(chrono[0])],
        ["First away game", firstAway && mlink(firstAway), firstAway && when(firstAway)],
        ["Newest ground", newest && E(newest.stadium), newest && mlink(newest, newest.date)],
      ]) +
      sec("Travel", [
        [
          "Longest single trip",
          trip && `${num(trip.miles)} miles`,
          trip && `${mlink(trip)} · ${E(trip.location)}`,
        ],
        [
          "Most miles in a season",
          milesS && milesS.s,
          milesS && `${num(milesS.mi)} miles over ${milesS.n} games`,
        ],
        ["Most games in a season", gamesS && gamesS.s, gamesS && `${gamesS.n} games (all matches)`],
      ]) +
      sec("Referees", [
        ["Most seen referee", ref && rfLink(ref.r), ref && `${ref.n} games`],
        [
          "Best Coventry record with a referee (5+ games)",
          luckyRef && rfLink(luckyRef.t),
          luckyRef && rec(luckyRef),
        ],
        [
          "Worst Coventry record with a referee (5+ games)",
          unluckyRef && rfLink(unluckyRef.t),
          unluckyRef && rec(unluckyRef),
        ],
      ]) +
      `<p class="meta">Miles are estimated round trips. Streaks count the Coventry senior games I attended, in order.</p>`
    );
  }
  $("records").onclick = (e) => {
    let b = e.target.closest("[data-r]");
    if (b) go({ v: "records", s: b.dataset.r });
    let c = e.target.closest("[data-slmode], [data-sl]");
    if (!c) return;
    if (c.dataset.slmode) ((slMode = c.dataset.slmode), (slPick = ""));
    else slPick = slPick === c.dataset.sl ? "" : c.dataset.sl;
    let at = c.dataset.slmode ? `[data-slmode="${slMode}"]` : `[data-sl="${c.dataset.sl}"]`;
    $("recordBody").innerHTML = scoreGrid();
    $("recordBody").querySelector(at)?.focus({ preventScroll: true });
    if (slPick) $("slGames").scrollIntoView({ block: "nearest", behavior: "smooth" });
  };
  onFirstOpen("records", () => {
    $("records").innerHTML =
      '<h2>Records</h2><div class="tabs"><button class="on" data-r="headline">Headline</button><button data-r="matches">Matches</button><button data-r="players">Players</button><button data-r="positions">Positions</button><button data-r="managers">Managers</button><button data-r="referees">Referees</button><button data-r="teams">Teams</button><button data-r="competitions">Competitions</button><button data-r="scorelines">Scorelines</button><button data-r="grounds">Grounds</button><button data-r="seasons">Seasons</button><button data-r="milestones">Milestones</button></div><div id="recordBody"></div>';
    records();
  });
  // ---- Charts and decoration for the Records and Statistics tabs
  function ricons() {
    return [
      [/hat-trick/i, "🎩"],
      [/referee/i, "🧑‍⚖️"],
      [/attendance|crowd/i, "👥"],
      [/comeback/i, "🔄"],
      [/lead lost|collapse/i, "😬"],
      [/unbeaten|winning run|streak|without a win|run/i, "🔥"],
      [/loss|defeat|worst|unluck/i, "💔"],
      [/win|best|luck/i, "🏆"],
      [/scor|goal/i, "⚽"],
      [/player|appearance|watched|span/i, "👤"],
      [/ground|stadium/i, "🏟️"],
      [/trip|miles|travel/i, "🚗"],
      [/season/i, "📅"],
      [/first|newest|latest|milestone|\d+(st|nd|rd|th)/i, "⭐"],
    ];
  }
  function decorate(root) {
    root.querySelectorAll(".record > h3").forEach((h) => {
      if (h.querySelector(".rico")) return;
      let t = h.textContent,
        ic = (ricons().find(([re]) => re.test(t)) || [0, "📊"])[1];
      h.insertAdjacentHTML("afterbegin", `<span class="rico">${ic}</span>`);
    });
  }
  function chart(title, rows, opts = {}) {
    let max = Math.max(1, ...rows.map((r) => r.parts.reduce((a, p) => a + p[1], 0)));
    return `<div class="chart"><div class="chart-head"><h3>${title}</h3>${opts.legend ? `<div class="legend">${opts.legend.map(([c, l]) => `<span><i class="${c}"></i>${l}</span>`).join("")}</div>` : ""}</div>${rows
      .map(
        (r) =>
          `<div class="crow"><span class="clabel">${r.html || E(r.label)}</span><span class="cbar">${r.parts
            .filter((p) => p[1])
            .map(([c, v]) => `<i class="${c}" style="width:${(100 * v) / max}%" title="${v}"></i>`)
            .join("")}</span><span class="cval">${r.value}</span></div>`,
      )
      .join("")}</div>`;
  }
  function wdlLegend() {
    return [
      ["W", "Won"],
      ["D", "Drawn"],
      ["L", "Lost"],
    ];
  }
  function wdlRow(label, t) {
    // works for tally() results (g) and Teams-tab rows (h2h); falls back to W+D+L
    let g = t.g ?? t.h2h ?? t.w + t.d + t.l;
    return {
      label,
      parts: [
        ["W", t.w],
        ["D", t.d],
        ["L", t.l],
      ],
      value: `${g} · ${t.w}-${t.d}-${t.l} · ${g ? Math.round((100 * t.w) / g) : 0}%`,
    };
  }
  function seasonChart() {
    return chart(
      "Coventry record by season",
      seasonRows.filter((r) => r.g).map((r) => wdlRow(r.s, r)),
      { legend: wdlLegend() },
    );
  }
  function statsOverview() {
    let t = tally(senior),
      home = tally(senior.filter((m) => place(m) === "home")),
      away = tally(senior.filter((m) => place(m) === "away")),
      neutral = tally(senior.filter((m) => place(m) === "neutral")),
      cs = senior.filter((m) => +m.og === 0).length,
      att = senior.filter((m) => +m.attendance),
      avg = att.length ? Math.round(att.reduce((a, m) => a + +m.attendance, 0) / att.length) : 0,
      miles = DB.matches.reduce((a, m) => a + (+m.miles || 0), 0),
      rows = seasonRows.filter((r) => r.g),
      card = (v, l, ic, sub) =>
        `<div class="card"><span class="ico">${ic}</span><div><div class="big">${v}</div><b>${l}</b><div class="sub">${sub}</div></div></div>`;
    return (
      `<div class="cards stat-cards">${[
        card(t.g, "Coventry games", "⚽", `W${t.w} D${t.d} L${t.l}`),
        card(
          Math.round(100 * t.pct) + "%",
          "Win rate",
          "🏆",
          `${Math.round((100 * (t.w + t.d)) / t.g)}% unbeaten`,
        ),
        card(`${t.gf}–${t.ga}`, "Goals for–against", "🥅", `${(t.gf / t.g).toFixed(2)} scored per game`),
        card(cs, "Clean sheets", "🧤", `${Math.round((100 * cs) / t.g)}% of games`),
        card(
          Math.round(miles).toLocaleString(),
          "Miles travelled",
          "🚗",
          `avg crowd ${avg.toLocaleString()}`,
        ),
      ].join("")}</div>` +
      chart(
        "Overall record",
        [
          wdlRow("All", t),
          wdlRow("Home", home),
          wdlRow("Away", away),
          ...(neutral.g ? [wdlRow("Neutral", neutral)] : []),
        ],
        { legend: wdlLegend() },
      ) +
      `<div class="chart-grid">${seasonChart()}${chart(
        "Goals by season",
        rows.map((r) => ({
          label: r.s,
          parts: [
            ["W", r.gf],
            ["L", r.ga],
          ],
          value: `${r.gf}–${r.ga}`,
        })),
        {
          legend: [
            ["W", "Scored"],
            ["L", "Conceded"],
          ],
        },
      )}</div>` +
      chart(
        "Average crowd at Coventry games by season",
        rows.map((r) => {
          let a = senior.filter((m) => m.season === r.s && +m.attendance),
            v = a.length ? Math.round(a.reduce((x, m) => x + +m.attendance, 0) / a.length) : 0;
          return { label: r.s, parts: [["B", v]], value: v ? v.toLocaleString() : "–" };
        }),
      )
    );
  }
  // ---- Statistics > Players / Teams / Grounds
  function statCards(list) {
    return `<div class="cards stat-cards">${list
      .map(
        ([v, l, ic, sub]) =>
          `<div class="card"><span class="ico">${ic}</span><div><div class="big">${v}</div><b>${l}</b><div class="sub">${sub || ""}</div></div></div>`,
      )
      .join("")}</div>`;
  }
  function searchBox(ph) {
    return `<div class="tools"><input class="tsearch" placeholder="${ph}"><span class="sub tcount"></span></div>`;
  }
  function statPlayers() {
    let rows = DB.players.map((p) => ({ p, s: PSTAT[p.name] })),
      cov = DB.players.filter(forCov).length,
      goals = DB.players.reduce((a, p) => a + p.goals.length, 0),
      newBy = {},
      top15 = [...rows].sort((a, b) => b.s.games - a.s.games).slice(0, 15);
    rows.forEach(({ s }) => {
      let m = s.apps
        .map((x) => x.m)
        .filter(Boolean)
        .sort((a, b) => a.iso.localeCompare(b.iso))[0];
      if (m) newBy[m.season] = (newBy[m.season] || 0) + 1;
    });
    let seasonsNew = Object.entries(newBy).sort((a, b) => b[0].localeCompare(a[0])),
      perGame = Math.round(rows.reduce((a, r) => a + r.s.games, 0) / DB.matches.length);
    return (
      statCards([
        [DB.players.length.toLocaleString(), "Players seen", "👥", `about ${perGame} per game`],
        [cov, "Coventry players", "👕", "any Coventry side"],
        [(DB.players.length - cov).toLocaleString(), "Opposition players", "🛡️", "never played for Coventry"],
        [
          goals,
          "Goals with a named scorer",
          "⚽",
          `${DB.players.filter((p) => p.goals.length).length} different scorers`,
        ],
        [
          rows.filter((r) => r.s.games === 1).length.toLocaleString(),
          "Seen only once",
          "👋",
          `${Math.round((100 * rows.filter((r) => r.s.games === 1).length) / rows.length)}% of all players`,
        ],
      ]) +
      `<div class="chart-grid">${chart(
        "Most watched players",
        top15.map(({ p, s }) => ({
          label: p.name,
          parts: [
            ["B", s.starts],
            ["D", s.games - s.starts],
          ],
          value: `${s.games} games · ${p.goals.length} goals`,
        })),
        {
          legend: [
            ["B", "Starts"],
            ["D", "Sub apps"],
          ],
        },
      )}${chart(
        "New players seen each season",
        seasonsNew.map(([se, n]) => ({ label: se, parts: [["W", n]], value: n })),
      )}</div>` +
      `<h3>Every player</h3>${searchBox("Search players or teams")}` +
      T(
        [
          "Player",
          "Teams",
          "Games",
          "Starts",
          "Sub apps",
          "Goals",
          "Yellow",
          "Red",
          "First seen",
          "Last seen",
        ],
        rows
          .sort((a, b) => b.s.games - a.s.games || a.p.name.localeCompare(b.p.name))
          .map(
            ({ p, s }) =>
              `<tr><td>${plink(p.name)}</td><td class="sub">${s.teams.map(E).join(", ")}</td><td>${s.games}</td><td>${s.starts}</td><td>${s.subs}</td><td>${p.goals.length}</td><td>${s.y}</td><td>${s.r}</td><td class="sub">${s.first}</td><td class="sub">${s.last}</td></tr>`,
          ),
      )
    );
  }
  function teamLink(t) {
    return `<span class="link" data-teamlink="${EA(t)}">${E(t)}</span>`;
  }
  function statTeams() {
    let rivals = TEAMS.filter((t) => t.team !== "Coventry City"),
      h2h = rivals.filter((t) => t.h2h),
      countries = new Set(TEAMS.map((t) => t.cc).filter(Boolean)),
      top = [...h2h].sort((a, b) => b.h2h - a.h2h || a.team.localeCompare(b.team)).slice(0, 15),
      byLeague = ["Premier League", "Championship", "League One", "League Two", "Other teams"].map((l) => {
        let ts = TEAMS.filter((t) => t.league === l);
        return {
          label: l,
          parts: [["B", ts.length]],
          value: `${ts.length} teams · ${ts.reduce((a, t) => a + t.apps, 0)} appearances`,
        };
      });
    return (
      statCards([
        [TEAMS.length, "Teams seen", "🛡️", `${countries.size} countries`],
        [h2h.length, "Coventry opponents", "⚔️", "teams Coventry have played"],
        [rivals.filter((t) => !h2h.includes(t)).length, "Others seen", "🌍", "never v Coventry"],
        [
          rivals.filter((t) => t.h2h >= 3 && t.l === 0).length,
          "Unbeaten against",
          "💪",
          "3+ games, never lost",
        ],
        [rivals.filter((t) => t.h2h >= 3 && t.w === 0).length, "Never beaten", "😩", "3+ games, no win"],
      ]) +
      `<div class="chart-grid">${chart(
        "Most played opponents",
        top.map((t) => wdlRow(t.team, t)),
        { legend: wdlLegend() },
      )}${chart("Teams seen by division", byLeague)}</div>` +
      `<h3>Every team</h3>${searchBox("Search teams or divisions")}` +
      T(
        ["Team", "Division", "Seen", "v Cov", "W", "D", "L", "GF", "GA", "Win %", "Last seen"],
        [...TEAMS]
          .sort((a, b) => b.apps - a.apps || a.team.localeCompare(b.team))
          .map(
            (t) =>
              `<tr><td>${t.cc ? flag(t.cc) : ""}${teamLink(t.team)}</td><td class="sub">${E(t.league)}</td><td>${t.apps}</td><td>${t.h2h || ""}</td><td>${t.h2h ? t.w : ""}</td><td>${t.h2h ? t.d : ""}</td><td>${t.h2h ? t.l : ""}</td><td>${t.h2h ? t.gf : ""}</td><td>${t.h2h ? t.ga : ""}</td><td>${t.h2h ? pct(t.w, t.h2h) : ""}</td><td class="sub">${t.last}</td></tr>`,
          ),
      )
    );
  }
  // Biggest crowds: home and away are Coventry first-team games. Neutral is any game I attended,
  // because Coventry have played too few neutral games to fill a list.
  function crowdLists() {
    let home = senior.filter((m) => !m.neutral && m.home === "Coventry City"),
      away = senior.filter((m) => !m.neutral && m.away === "Coventry City"),
      neutral = DB.matches.filter((m) => m.neutral),
      list = (title, ms, n, note) => {
        let top = ms
            .filter((m) => +m.attendance)
            .sort((a, b) => +b.attendance - +a.attendance || byDate(b, a))
            .slice(0, n),
          max = +top[0]?.attendance || 1;
        return `<div class="chart att"><div class="chart-head"><h3>${title}</h3></div><p class="sub">${note}</p><ol>${top
          .map(
            (m, i) =>
              `<li><b class="att-n">${i + 1}</b><span class="att-m">${mlink(m)}<span class="sub">${E(m.date)} · ${E(compLabel(m))} · ${gLink(m.stadium)}</span><span class="cbar"><i class="${m.cov ? m.wdl : "B"}" style="width:${(100 * +m.attendance) / max}%"></i></span></span><b class="att-v">${num(m.attendance)}</b></li>`,
          )
          .join("")}</ol></div>`;
      };
    return (
      `<h3>Biggest crowds</h3><div class="chart-grid">${list("Top 10 home attendances", home, 10, "Coventry first-team home games")}${list("Top 10 away attendances", away, 10, "Coventry first-team away games")}</div>` +
      `<div class="chart-grid">${list("Top 5 neutral attendances", neutral, 5, "Any game I've attended at a neutral venue")}</div>`
    );
  }
  function statGrounds() {
    let gs = [...group(chrono, (m) => m.stadium)].map(([st, ms]) => {
        let cov = ms.filter((m) => m.category === "Coventry City game"),
          att = ms.filter((m) => +m.attendance);
        return {
          st,
          ms,
          cov,
          t: tally(cov),
          c: country(ms[0]),
          cc: ms[0].home === "Coventry City" ? "ENG" : ms[0].hc,
          goals: ms.reduce((a, m) => a + +m.hs + +m.as, 0),
          avg: att.length ? Math.round(att.reduce((a, m) => a + +m.attendance, 0) / att.length) : 0,
          miles: +ms[0].miles || 0,
          first: ms[0],
          last: ms.at(-1),
        };
      }),
      countries = new Set(gs.map((g) => g.c)),
      most = [...gs].sort((a, b) => b.ms.length - a.ms.length),
      far = [...gs].sort((a, b) => b.miles - a.miles)[0],
      newest = [...gs].sort((a, b) => b.first.iso.localeCompare(a.first.iso))[0],
      byYear = {};
    gs.forEach((g) => (byYear[g.first.iso.slice(0, 4)] = (byYear[g.first.iso.slice(0, 4)] || 0) + 1));
    return (
      statCards([
        [gs.length, "Grounds visited", "🏟️", `${countries.size} countries`],
        [DB.grounds.filter((g) => g.visited).length + "/92", "League grounds", "🗺️", "current 92"],
        [most[0].ms.length, "Most visited", "🏠", gLink(most[0].st)],
        [num(far.miles), "Furthest trip (miles)", "✈️", gLink(far.st)],
        [E(newest.first.date), "Newest ground", "⭐", gLink(newest.st)],
      ]) +
      `<div class="chart-grid">${chart(
        "Most visited grounds (excluding home)",
        most
          .filter((g) => !/Coventry Building Society Arena|Highfield Road/.test(g.st))
          .slice(0, 15)
          .map((g) => ({
            label: g.st,
            parts: g.t.g
              ? [
                  ["W", g.t.w],
                  ["D", g.t.d],
                  ["L", g.t.l],
                  ["B", g.ms.length - g.t.g],
                ]
              : [["B", g.ms.length]],
            value: `${g.ms.length} games`,
          })),
        { legend: [...wdlLegend(), ["B", "Other games"]] },
      )}${chart(
        "New grounds by year",
        Object.entries(byYear)
          .sort((a, b) => b[0].localeCompare(a[0]))
          .map(([y, n]) => ({ label: y, parts: [["W", n]], value: n })),
      )}</div>` +
      crowdLists() +
      `<h3>Every ground</h3>${searchBox("Search grounds or countries")}` +
      T(
        [
          "Ground",
          "Country",
          "Games",
          "Coventry W-D-L",
          "Goals seen",
          "Avg crowd",
          "Round trip (miles)",
          "First visit",
          "Last visit",
        ],
        most.map(
          (g) =>
            `<tr class="grow" data-ground="${EA(g.st)}"><td>${flag(g.cc)}${gLink(g.st)}</td><td>${E(g.c)}</td><td>${g.ms.length}</td><td>${g.t.g ? `${g.t.w}-${g.t.d}-${g.t.l}` : "—"}</td><td>${g.goals}</td><td>${g.avg || "—"}</td><td>${g.miles || "—"}</td><td class="sub">${g.first.iso}</td><td class="sub">${g.last.iso}</td></tr>`,
        ),
      )
    );
  }
  $("stats").addEventListener("input", (e) => {
    if (!e.target.classList.contains("tsearch")) return;
    let q = e.target.value.toLowerCase(),
      tb = e.target.closest(".tools").nextElementSibling?.tBodies?.[0];
    if (!tb) return;
    let n = 0;
    [...tb.rows].forEach((r) => {
      if (r.classList.contains("gdetail")) return r.remove();
      let ok = !q || r.textContent.toLowerCase().includes(q);
      r.style.display = ok ? "" : "none";
      n += ok;
    });
    e.target.nextElementSibling.textContent = `${n} shown`;
  });
  $("stats").addEventListener("click", (e) => {
    let t = e.target.closest("[data-teamlink]");
    if (t) {
      go({ v: "teams", q: t.dataset.teamlink });
      return;
    }
    let r = e.target.closest("tr.grow");
    if (!r || e.target.closest("a")) return;
    if (r.nextElementSibling?.classList.contains("gdetail")) return r.nextElementSibling.remove();
    let ms = chrono.filter((m) => m.stadium === r.dataset.ground).reverse();
    r.insertAdjacentHTML(
      "afterend",
      `<tr class="gdetail"><td colspan="9">${ms
        .map(
          (m) =>
            `<p class="hist ${m.cov ? m.wdl : ""}">${m.cov ? `<span class="chip ${m.wdl}">${m.wdl}</span>` : ""}<a href="#${m.id}">${E(m.date)} · ${E(m.home)} ${m.hs}–${m.as} ${E(m.away)}</a> <span class="sub">${E(compLabel(m))}${+m.attendance ? " · " + num(m.attendance) : ""}</span></p>`,
        )
        .join("")}</td></tr>`,
    );
  });
  // ---- Season trend charts (Statistics › Seasons): Coventry first-team games only, as for all season figures.
  function svgTrend(title, cats, series, opts = {}) {
    let W = 560,
      H = 230,
      L = 38,
      R = 10,
      T = 12,
      B = 44,
      n = cats.length,
      bw = (W - L - R) / n,
      x = (i) => L + bw * (i + 0.5),
      bars = series.filter((s) => s.type === "bar"),
      lines = series.filter((s) => s.type !== "bar"),
      stackMax = Math.max(0, ...cats.map((_, i) => bars.reduce((a, s) => a + (s.v[i] || 0), 0))),
      lineMax = Math.max(0, ...lines.flatMap((s) => s.v.filter((v) => v != null))),
      [max, div] = niceScale(opts.max ?? Math.max(stackMax, lineMax)),
      y = (v) => T + (H - T - B) * (1 - v / max),
      fmt = opts.fmt || ((v) => v.toLocaleString()),
      ticks = Array.from({ length: div + 1 }, (_, i) => (i * max) / div),
      out = ticks
        .map((t) => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" class="tg"/><text x="${L - 5}" y="${y(t) + 3}" class="ty">${fmt(t, true)}</text>`)
        .join("");
    cats.forEach((c, i) => {
      let base = 0;
      bars.forEach((s) => {
        let v = s.v[i] || 0;
        if (v)
          out += `<rect x="${x(i) - bw * 0.36}" width="${bw * 0.72}" y="${y(base + v)}" height="${y(base) - y(base + v)}" fill="${s.c}" rx="2"><title>${c} · ${s.name}: ${fmt(v)}</title></rect>`;
        base += v;
      });
      out += `<text class="tx" transform="translate(${x(i) + 3},${H - B + 12}) rotate(-50)">${c.replace(/^(19|20)(\d\d)\/(\d\d)$/, "$2/$3")}</text>`;
    });
    if (opts.avg != null)
      out += `<line x1="${L}" x2="${W - R}" y1="${y(opts.avg)}" y2="${y(opts.avg)}" class="tavg"/><text x="${L + 4}" y="${y(opts.avg) - 4}" class="tavgl">average ${fmt(opts.avg)}</text>`;
    lines.forEach((s) => {
      let pts = s.v.map((v, i) => (v == null ? null : [x(i), y(v), v, i])).filter(Boolean);
      out += `<polyline points="${pts.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ")}" fill="none" stroke="${s.c}" stroke-width="2.2" stroke-linejoin="round"/>`;
      out += pts
        .map(
          ([px, py, v, i]) =>
            `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${s.weak?.[i] ? 3 : 4}" fill="${s.weak?.[i] ? "#fff" : s.c}" stroke="${s.c}" stroke-width="2"><title>${cats[i]} · ${s.name}: ${fmt(v)}${s.note?.[i] || ""}</title></circle>`,
        )
        .join("");
    });
    return `<div class="chart trend"><div class="chart-head"><h3>${title}</h3><div class="legend">${series.map((s) => `<span><i style="background:${s.c}"></i>${s.name}</span>`).join("")}</div></div><svg viewBox="0 0 ${W} ${H}" class="tsvg">${out}</svg>${opts.foot ? `<div class="sub">${opts.foot}</div>` : ""}</div>`;
    // axis top and number of gridlines, so the steps are round numbers (10, 20, 250, 1,000...)
    function niceScale(v) {
      if (v <= 0) return [1, 4];
      let best;
      for (let d of [4, 5, 6]) {
        let raw = v / d,
          p = 10 ** Math.floor(Math.log10(raw)),
          step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= raw - 1e-9);
        if (!best || step * d < best[0]) best = [step * d, d];
      }
      return best;
    }
  }
  function seasonTrends() {
    let rows = [...seasonRows].filter((r) => r.g).sort((a, b) => a.s.localeCompare(b.s)),
      cats = rows.map((r) => r.s),
      ms = (s) => senior.filter((m) => m.season === s),
      home = rows.map((r) => ms(r.s).filter((m) => place(m) === "home").length),
      away = rows.map((r) => ms(r.s).filter((m) => place(m) === "away").length),
      neutral = rows.map((r) => ms(r.s).filter((m) => place(m) === "neutral").length),
      miles = rows.map((r) => ms(r.s).reduce((a, m) => a + (+m.miles || 0), 0)),
      weak = rows.map((r) => r.g < 5),
      tot = tally(senior),
      allMiles = miles.reduce((a, b) => a + b, 0),
      best = [...rows].filter((r) => r.g >= 10).sort((a, b) => b.pct - a.pct)[0],
      busiest = [...rows].sort((a, b) => b.g - a.g)[0],
      far = rows[miles.indexOf(Math.max(...miles))],
      pc = (v) => Math.round(100 * v) + "%";
    return (
      `<div class="cards stat-cards c4">` +
      [
        ["📅", busiest.s, `busiest season · ${busiest.g} games`],
        ["🏆", best ? best.s : "–", best ? `best win rate (10+ games) · ${pc(best.pct)}` : ""],
        ["🚗", far.s, `most miles · ${Math.max(...miles).toLocaleString()}`],
        ["🛣️", allMiles.toLocaleString(), "miles to Coventry games in all"],
      ]
        .map(([i, b, s]) => `<div class="card"><span class="ico">${i}</span><div><div class="big">${b}</div><div class="sub">${s}</div></div></div>`)
        .join("") +
      `</div><div class="chart-grid">` +
      svgTrend("Games I went to", cats, [
        { name: "Home", type: "bar", c: "#1a6f9f", v: home },
        { name: "Away", type: "bar", c: "#6cc4ea", v: away },
        { name: "Neutral", type: "bar", c: "#e0b020", v: neutral },
      ]) +
      svgTrend("Win rate", cats, [{ name: "Win %", c: "#3aa655", v: rows.map((r) => r.pct), weak }], {
        max: 1,
        avg: tot.pct,
        fmt: (v) => Math.round(v * 100) + "%",
        foot: "Hollow points are seasons with fewer than 5 games, so treat them with care.",
      }) +
      svgTrend("Goals per game", cats, [
        { name: "Scored", c: "#3aa655", v: rows.map((r) => r.gf / r.g), weak },
        { name: "Conceded", c: "#d9534f", v: rows.map((r) => r.ga / r.g), weak },
      ], { max: 5, fmt: (v, axis) => (axis ? String(v) : v.toFixed(2)) }) +
      svgTrend("Miles travelled", cats, [{ name: "Miles", type: "bar", c: "#8e5cc9", v: miles }], {
        foot: "Round-trip estimate from the workbook's Miles column.",
      }) +
      `</div>`
    );
  }
  function stats(v = "overview") {
    if (v === "overview") $("statBody").innerHTML = statsOverview();
    else if (v === "seasons")
      $("statBody").innerHTML =
        seasonTrends() +
        seasonChart() +
        T(
          ["Season", ...RECORD_HEAD.slice(1)],
          seasonRows.map((r) => teamRow({ ...r, t: r.s })),
        );
    else if (v === "players") $("statBody").innerHTML = statPlayers();
    else if (v === "managers") $("statBody").innerHTML = statManagers();
    else if (v === "referees") $("statBody").innerHTML = statReferees();
    else if (v === "positions") $("statBody").innerHTML = statPositions();
    else if (v === "teams") $("statBody").innerHTML = statTeams();
    else if (v === "grounds") $("statBody").innerHTML = statGrounds();
    else if (v === "goals")
      $("statBody").innerHTML =
        goalCards() +
        T(
          ["Player", "Goals"],
          DB.players
            .filter((p) => p.goals.length)
            .sort((a, b) => b.goals.length - a.goals.length)
            .map((p) => `<tr><td>${E(p.name)}</td><td>${p.goals.length}</td></tr>`),
        );
    else $("statBody").innerHTML = moreStats(v);
    onTab($("stats"), "data-s", v);
    sort($("statBody"));
    decorate($("statBody"));
  }
  $("stats").onclick = (e) => {
    let b = e.target.closest("[data-s]");
    if (b) go({ v: "stats", s: b.dataset.s });
  };
  onFirstOpen("stats", () => {
    $("stats").innerHTML =
      '<h2>Statistics</h2><div class="tabs"><button class="on" data-s="overview">Overview</button><button data-s="seasons">Seasons</button><button data-s="players">Players</button><button data-s="positions">Positions</button><button data-s="managers">Managers</button><button data-s="referees">Referees</button><button data-s="teams">Teams</button><button data-s="goals">Goals</button><button data-s="competitions">Competitions</button><button data-s="grounds">Grounds</button><button data-s="other">Other Games</button></div><div id="statBody"></div>';
    stats();
  });
  // In Memoriam: people Carl saw who have since died (register from the workbook's
  // Player Memorials sheet, birth dates and second sources in data/memorial-extra.json)
  function memoriam() {
    let byId = new Map(DB.matches.map((m) => [m.id, m])),
      plainName = (n) =>
        String(n)
          .replace("†", "")
          .normalize("NFKD")
          .replace(/[\u0300-\u036f]/g, "")
          .trim()
          .toLowerCase(),
      players = new Map(DB.players.map((p) => [plainName(p.name), p.name])),
      managers = new Map(Object.keys(MANAGERS).map((n) => [plainName(n), n])),
      list = (DB.memorial || []).map((x) => ({
        ...x,
        m: byId.get(x.last),
        kind: x.role === "Manager" || x.role === "Referee" ? x.role : "Player",
      })),
      referees = new Map(Object.keys(REFEREES).map((n) => [plainName(n), n])),
      // Names open the person's own page
      name = (x) => {
        let pn = players.get(plainName(x.name)),
          mn = managers.get(plainName(x.name)),
          rn = referees.get(plainName(x.name));
        if (x.kind === "Manager" && mn) return `<span class="link" data-manager="${EA(mn)}">${E(x.name)}</span>`;
        if (x.kind === "Referee" && rn) return `<span class="link" data-referee="${EA(rn)}">${E(x.name)}</span>`;
        if (x.kind === "Player" && pn) return `<span class="link" data-player="${EA(pn)}">${E(x.name)}</span>`;
        return x.m ? `<a class="link" href="#${x.m.id}">${E(x.name)}</a>` : E(x.name);
      },
      what = (x) =>
        x.kind === "Manager"
          ? `managing ${E(x.team)}`
          : x.kind === "Referee"
            ? "refereeing"
            : /unused|bench/i.test(x.role)
              ? `on the ${E(x.team)} bench (did not play)`
              : /used/i.test(x.role)
                ? `coming on for ${E(x.team)}`
                : `playing for ${E(x.team)}`,
      times = (n) => (n === 1 ? "Seen once" : n === 2 ? "Seen twice" : `Seen ${n} times`),
      plaque = (x) =>
        `<div class="mem" data-kind="${x.kind}">${x.kind === "Referee" ? '<span class="mem-ref" title="Referee">⚖</span>' : crest(x.team, "mem-crest")}` +
        `<h3>${name(x)}</h3><p class="mem-years">${x.born ? E(x.born.slice(-4)) + " – " : ""}${E(x.died.slice(-4))}</p>` +
        `<p class="mem-small">${x.age != null ? `Aged ${x.ageApprox ? "about " : ""}${x.age} · ` : ""}${x.kind}</p>` +
        `<p class="mem-small mem-about">${E(x.about.replace(/^(Manager|Player|Referee) — /, "").replace(/ \(born \d{4}\)$/, "").replace(/; /g, " · "))}</p>` +
        (x.m
          ? `<a class="mem-last" href="#${x.m.id}"><span>Last seen ${what(x)}</span><b>${E(line(x.m))}</b><span>${E(nice(x.m.iso))} · ${E(compLabel(x.m))}</span></a>`
          : '<p class="mem-small">Not found in the match data</p>') +
        `<p class="mem-small">${times(x.games)}</p>` +
        `<details class="mem-more"><summary>Dates and sources</summary><p>${x.born ? `Born ${E(x.born)}<br>` : ""}Died ${E(x.died)}</p>${x.notes.length ? `<p>${x.notes.map(E).join("<br>")}</p>` : ""}<p>${x.sources.map((s) => (s[1] ? `<a href="${EA(s[1])}" target="_blank" rel="noopener">${E(s[0])}</a>` : E(s[0]))).join("<br>")}</p></details></div>`,
      count = (k) => list.filter((x) => x.kind === k).length,
      kinds = [["Player", "Players"], ["Manager", "Managers"], ["Referee", "Referees"]].filter(([k]) => count(k));
    return (
      `<div class="mem-hero"><svg viewBox="0 0 40 70" width="46" height="80" aria-hidden="true"><defs><radialGradient id="memGlow"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".75"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient></defs><circle cx="20" cy="18" r="20" fill="url(#memGlow)"/><path d="M20 5c6 8 7 12 7 15a7 7 0 0 1-14 0c0-3 1-7 7-15z" fill="#ffc94d"/><path d="M20 14c3 4 3 6 3 8a3 3 0 0 1-6 0c0-2 0-4 3-8z" fill="#fff6d8"/><rect x="12" y="30" width="16" height="36" rx="2" fill="#f3ead6"/><path d="M20 26v5" stroke="#333" stroke-width="1.5"/></svg><div><h2>In Memoriam</h2><p>Remembering the ${list.length} players, managers and officials I saw who are no longer with us.</p>${nextAnniversary(list)}</div></div>` +
      `<div class="mem-filter"><button type="button" class="on" aria-pressed="true" data-mem="">All ${list.length}</button>${kinds.map(([k, t]) => `<button type="button" aria-pressed="false" data-mem="${k}">${t} ${count(k)}</button>`).join("")}</div>` +
      `<div class="memorial">${list.map(plaque).join("")}</div>` +
      `<p class="meta">Dates are checked against a second source. Ages are at the date of death.</p>`
    );
  }
  // The next date (today included) on which someone in the register died
  function nextAnniversary(list) {
    let now = new Date(),
      today = new Date(now.getFullYear(), now.getMonth(), now.getDate()),
      soon = list
        .map((x) => {
          let [y, mo, d] = x.diedIso.split("-").map(Number),
            on = new Date(today.getFullYear(), mo - 1, d);
          if (on < today) on = new Date(today.getFullYear() + 1, mo - 1, d);
          return { x, on, n: on.getFullYear() - y };
        })
        .filter((a) => a.n > 0)
        .sort((a, b) => a.on - b.on)[0];
    if (!soon) return "";
    let { x, on, n } = soon,
      th = n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th",
      day = on.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    return `<p class="mem-next">${+on === +today ? `Remembered today: <b>${E(x.name)}</b>, ${n}${th} anniversary` : `Next anniversary: <b>${E(x.name)}</b>, ${n}${th} anniversary on ${day}`}</p>`;
  }
  // ---- Coventry Connections: players I've seen for another club who also played for Coventry at some point.
  // Their dates at Coventry are in data/connections.json; the games come from the line-ups.
  const HERE_NOW = "9999";
  // Where a game falls in a player's Coventry career. Often only the year is known, so a game inside the last
  // year of a spell counts as "after": they were on another club's team sheet that day.
  function spellTiming(spells, iso) {
    if (iso < spells[0][0]) return "before";
    let last = spells.at(-1);
    if (last[1].startsWith(HERE_NOW) ? false : iso.slice(0, 4) >= last[1].slice(0, 4)) return "after";
    return "between";
  }
  function spellText(spells) {
    return spells
      .map(([a, b, loan]) => {
        let y = a.slice(0, 4),
          z = b.slice(0, 4);
        return (z === HERE_NOW ? `${y} to now` : y === z ? y : `${y}–${z}`) + (loan ? " (loan)" : "");
      })
      .join(", ");
  }
  function connectionList() {
    let on = (x) => !/unused|unconfirmed|unverified/i.test(x.role);
    return DB.players
      .filter((p) => SPELLS[p.name])
      .map((p) => {
        let spells = SPELLS[p.name],
          games = p.opp
            .filter((x) => on(x) && !isCov(x.team))
            .map((x) => ({
              m: MID[x.id],
              team: x.team,
              v: isCov(x.opp),
              when: spellTiming(spells, MID[x.id].iso),
              goals: p.goals.filter((g) => g.id === x.id && g.team === x.team).length,
            }))
            .sort((a, b) => b.m.iso.localeCompare(a.m.iso)),
          clubs = {};
        games.forEach((g) => (clubs[g.team] = (clubs[g.team] || 0) + 1));
        return {
          name: p.name,
          spells,
          games,
          clubs: Object.entries(clubs).sort((a, b) => b[1] - a[1]),
          cov: p.cov.filter(on).length,
          covGoals: p.goals.filter((g) => isCov(g.team)).length,
          now: spells.at(-1)[1].startsWith(HERE_NOW),
          hurt: games.reduce((n, g) => n + (g.v ? g.goals : 0), 0),
        };
      })
      .filter((x) => x.games.length)
      .sort((a, b) => b.games.length - a.games.length || b.cov - a.cov || a.name.localeCompare(b.name));
  }
  const CN_FILTERS = [
    ["", "All", () => true],
    ["before", "Before they joined", (x) => x.games.some((g) => g.when === "before")],
    ["after", "After they left", (x) => x.games.some((g) => g.when === "after")],
    ["now", "At Coventry now", (x) => x.now],
    ["hurt", "Scored against us", (x) => x.hurt],
    ["never", "Never seen for Coventry", (x) => !x.cov],
    ["other", "In games without Coventry", (x) => x.games.some((g) => !g.v)],
  ];
  function connectionsView(list) {
    let games = (n) => `${n} game${n === 1 ? "" : "s"}`,
      goals = (n) => (n ? `, ${n} goal${n === 1 ? "" : "s"}` : ""),
      n = (k) => list.filter(CN_FILTERS.find((f) => f[0] === k)[2]).length,
      when = { before: "Before", after: "After", between: "Between spells" },
      hurt = list.reduce((t, x) => t + x.hurt, 0),
      game = (g) =>
        `<a href="#${g.m.id}"><span class="cn-when ${g.when}">${when[g.when]}</span><span><b>${E(g.m.home)} ${g.m.hs}–${g.m.as} ${E(g.m.away)}</b><span class="sub">${E(nice(g.m.iso))} · for ${E(g.team)}${g.goals ? " · " + "⚽".repeat(g.goals) : ""}</span></span></a>`,
      card = (x) =>
        `<div class="cn" data-name="${EA((x.name + " " + x.clubs.map((c) => c[0]).join(" ")).toLowerCase())}" data-cn="${CN_FILTERS.filter((f) => f[0] && f[2](x)).map((f) => f[0]).join(" ")}">` +
        `<div class="cn-top">${avatar(x.name, true)}<div><div class="tile-name">${plink(x.name)}</div><div class="sub">At Coventry ${spellText(x.spells)}</div></div></div>` +
        `<div class="cn-sides"><div>${crest("Coventry City")}<span>${x.cov ? `<b>${games(x.cov)}</b>${goals(x.covGoals)}` : "Never seen for Coventry"}</span></div>${x.clubs
          .map(([t, k]) => `<div>${crest(t)}<span>${E(t)}: <b>${games(k)}</b>${goals(x.games.reduce((s, g) => s + (g.team === t ? g.goals : 0), 0))}</span></div>`)
          .join("")}</div>` +
        `<details><summary>${x.games.length === 1 ? "See the game" : `See the ${x.games.length} games`} for other clubs</summary><div class="cn-games">${x.games.map(game).join("")}</div></details></div>`;
    return (
      `<h2>Coventry Connections</h2><p>Players I've seen play for another club who also played for Coventry at some point.</p>` +
      statCards([
        [list.length, "Connections", "🔗", `${list.length - n("never")} of them I've also seen for Coventry`],
        [n("before"), "Before they joined", "👀", "seen for another club first"],
        [n("after"), "After they left", "👋", "seen again somewhere else"],
        [n("now"), "At Coventry now", "🏠", "who I once saw for another club"],
        [hurt, "Goals against us", "😬", `by ${n("hurt")} past or future Coventry players`],
      ]) +
      `<div class="lb-grid">` +
      board("Seen most for other clubs", "👀", list.map((x) => ({ name: x.name, cov: true, v: x.games.length, sub: E(x.clubs.map((c) => c[0]).slice(0, 2).join(", ")) + (x.clubs.length > 2 ? ` +${x.clubs.length - 2}` : "") })), "games") +
      board(
        "Scored most against Coventry",
        "😬",
        [...list].sort((a, b) => b.hurt - a.hurt || a.name.localeCompare(b.name)).map((x) => ({ name: x.name, cov: true, v: x.hurt, sub: E([...new Set(x.games.filter((g) => g.v && g.goals).map((g) => g.team))].join(", ")) })),
        "goals",
      ) +
      `</div><h3 class="sec">Every connection</h3>` +
      `<div class="mem-filter">${CN_FILTERS.map(([k, t], i) => `<button type="button" class="${i ? "" : "on"}" aria-pressed="${!i}" data-cf="${k}">${t} ${n(k)}</button>`).join("")}</div>` +
      `<div class="tools"><input class="tsearch" aria-label="Find a player or club" placeholder="Find a player or club"><span class="sub tcount"></span></div>` +
      `<div class="cn-grid">${list.map(card).join("")}</div>` +
      `<p class="meta">Only games where they got on the pitch count, not games spent on the bench. All of Coventry's games and the other games I've been to are included.</p>`
    );
  }
  // The filter pills and search box over a list of .cn cards: data-<pill> on a button is matched against
  // the words in data-<card> on each card
  function cardFilter(box, pill, card) {
    let pick = "",
      cards = [...box.querySelectorAll(".cn")],
      pills = box.querySelectorAll(`[data-${pill}]`),
      find = box.querySelector(".tsearch"),
      plain = (s) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(),
      draw = () => {
        let q = plain(find.value),
          shown = 0;
        cards.forEach((c) => {
          c.hidden = !((!pick || c.dataset[card].split(" ").includes(pick)) && plain(c.dataset.name).includes(q));
          if (!c.hidden) shown++;
        });
        box.querySelector(".tcount").textContent = shown === 1 ? "1 player" : `${shown} players`;
      };
    find.oninput = draw;
    pills.forEach((b) => {
      b.onclick = () => {
        pick = b.dataset[pill];
        pills.forEach((o) => {
          o.classList.toggle("on", o === b);
          o.setAttribute("aria-pressed", o === b);
        });
        draw();
      };
    });
    draw();
  }
  onFirstOpen("connections", () => {
    let box = $("connections");
    box.innerHTML = connectionsView(connectionList());
    cardFilter(box, "cf", "cn");
  });
  // ---- Well-Travelled Players: who I've seen play for the most different clubs. Only games they got on the
  // pitch count. A club's U21s, U23s and "Jong" side are the same club, and national teams are not clubs.
  const parentClub = (t) => t.replace(/^Jong\s+/, "").replace(/(\s+FC)?\s+U\d\d$/, "");
  const NATIONAL = /^(England|Scotland)$|^(Gabon|Honduras|Italy|Japan|Mexico|Netherlands|Senegal|South Korea|Switzerland|United Arab Emirates) U\d\d$/;
  function travellers() {
    return DB.players
      .filter((p) => !/not (yet )?identified|^unknown|^unnamed/i.test(p.name))
      .map((p) => {
        let clubs = {},
          country = {},
          games = 0;
        PSTAT[p.name].apps
          .filter((x) => x.m && !/unused|unconfirmed|unverified/i.test(x.role))
          .sort((a, b) => a.m.iso.localeCompare(b.m.iso) || a.id.localeCompare(b.id))
          .forEach((x) => {
            if (NATIONAL.test(x.team)) return (country[x.team] = (country[x.team] || 0) + 1);
            let c = (clubs[parentClub(x.team)] ||= { games: [], goals: 0 });
            c.games.push(x.m);
            c.goals += p.goals.filter((g) => g.id === x.id && g.team === x.team).length;
            games++;
          });
        return { name: p.name, clubs: Object.entries(clubs), country: Object.keys(country), games, cov: !!clubs["Coventry City"] };
      })
      .filter((x) => x.clubs.length > 1)
      .sort((a, b) => b.clubs.length - a.clubs.length || b.games - a.games || a.name.localeCompare(b.name));
  }
  function travellersView(all) {
    let list = all.filter((x) => x.clubs.length > 2),
      most = all[0].clubs.length,
      top = all.filter((x) => x.clubs.length === most),
      counts = [...new Set(list.map((x) => x.clubs.length))],
      yr = (m) => m.iso.slice(0, 4),
      years = (g) => yr(g[0]) + (yr(g.at(-1)) !== yr(g[0]) ? `–${yr(g.at(-1))}` : ""),
      games = (n) => `${n} game${n === 1 ? "" : "s"}`,
      pill = (k, t, n, on) => `<button type="button" class="${on ? "on" : ""}" aria-pressed="${!!on}" data-tf="${k}">${t} ${n}</button>`,
      card = (x) =>
        `<div class="cn" data-name="${EA((x.name + " " + x.clubs.map((c) => c[0]).join(" ")).toLowerCase())}" data-tv="${x.clubs.length}${x.cov ? " cov" : ""}">` +
        `<div class="cn-top">${avatar(x.name, x.cov)}<div><div class="tile-name">${plink(x.name)}</div><div class="sub">${games(x.games)}${x.country.length ? ` · also seen for ${E(x.country.join(", "))}` : ""}</div></div><div class="tv-n"><b>${x.clubs.length}</b>clubs</div></div>` +
        `<ol class="tv-clubs">${x.clubs.map(([t, c]) => `<li>${crest(t)}<span><b>${E(t)}</b><span class="sub">${years(c.games)} · ${games(c.games.length)}${c.goals ? ` · ${c.goals} goal${c.goals === 1 ? "" : "s"}` : ""}</span></span></li>`).join("")}</ol>` +
        `<details><summary>${`See the ${x.games} games`}</summary><div class="cn-games">${x.clubs
          .flatMap(([t, c]) => c.games.map((m) => [t, m]))
          .sort((a, b) => a[1].iso.localeCompare(b[1].iso))
          .map(([t, m]) => `<a href="#${m.id}">${crest(t)}<span><b>${E(m.home)} ${m.hs}–${m.as} ${E(m.away)}</b><span class="sub">${E(nice(m.iso))}</span></span></a>`)
          .join("")}</div></details></div>`;
    return (
      `<h2>Well-Travelled Players</h2><p>The players I've seen turn out for the most different clubs.</p>` +
      statCards([
        [most, "Most clubs", "🧳", top.length > 2 ? `${top.length} players` : E(top.map((x) => x.name).join(" and "))],
        [list.length, "Seen for three or more", "👕", "all listed below"],
        [all.length - list.length, "Seen for two clubs", "✌️", "not listed here"],
        [list.filter((x) => x.cov).length, "Also seen for Coventry", "🏠", "of those listed below"],
      ]) +
      `<div class="mem-filter">${pill("", "All", list.length, true)}${counts.map((n) => pill(n, `${n} clubs:`, list.filter((x) => x.clubs.length === n).length)).join("")}${pill("cov", "Played for Coventry", list.filter((x) => x.cov).length)}</div>` +
      `<div class="tools"><input class="tsearch" aria-label="Find a player or club" placeholder="Find a player or club"><span class="sub tcount"></span></div>` +
      `<div class="cn-grid">${list.map(card).join("")}</div>` +
      `<p class="meta">Clubs are in the order I first saw the player for them. Only games where they got on the pitch count. A club's youth side counts as the same club, and national teams don't count as clubs.</p>`
    );
  }
  onFirstOpen("mostclubs", () => {
    let box = $("mostclubs");
    box.innerHTML = travellersView(travellers());
    cardFilter(box, "tf", "tv");
  });
  onFirstOpen("memoriam", () => {
    let box = $("memoriam");
    box.innerHTML = memoriam();
    box.querySelectorAll("[data-mem]").forEach((b) => {
      b.onclick = () => {
        box.querySelectorAll("[data-mem]").forEach((o) => {
          o.classList.toggle("on", o === b);
          o.setAttribute("aria-pressed", o === b);
        });
        box.querySelectorAll(".mem").forEach((c) => (c.hidden = !!b.dataset.mem && c.dataset.kind !== b.dataset.mem));
      };
    });
  });
  let next = Math.max(...DB.matches.map((m) => +m.id.slice(-6))) + 1;
  $("add").innerHTML =
    `<h2>＋ Add Match</h2><p class="meta">This builds a checked summary of a match. To add it to the site, add the match to the workbook (Visit Log and the event/line-up sheets), then run <code>scripts/build_data.py</code> and commit <code>data/football.json</code>.</p><div class="entry"><div class="entry-grid"><label>Match ID</label><input id="aid" readonly value="MATCH-${String(next).padStart(6, "0")}"><label>Category</label><select id="acat"><option>Coventry City game</option><option>Coventry Youth</option><option>Other</option></select><label>Date</label><input id="adate" type="date"><label>Kick-off</label><input id="akick" type="time"><label>Home team</label><input id="ahome"><label>Away team</label><input id="aaway"><label>Home score</label><input id="ahs" type="number"><label>Away score</label><input id="aas" type="number"><label>Competition</label><input id="acomp"><label>Round / Stage</label><input id="around"><label>Ground</label><input id="aground"><label>Location</label><input id="aloc"></div><h3>Goals</h3><textarea id="agoals" rows="5" placeholder="Team | Scorer | Minute | Penalty Yes/No | Own Goal Yes/No"></textarea><h3>Cards</h3><textarea id="acards" rows="5" placeholder="Team | Player | Minute | Card type"></textarea><h3>Home lineup</h3><textarea id="ahxi" rows="6" placeholder="Player | Starter/Used Substitute/Unused Substitute | On minute | Off minute"></textarea><h3>Away lineup</h3><textarea id="aaxi" rows="6" placeholder="Player | Starter/Used Substitute/Unused Substitute | On minute | Off minute"></textarea><div id="aval" class="valid">Complete required fields.</div><button id="build" type="button">Build validated package</button><pre id="package"></pre></div>`;
  function lines(x) {
    return x
      .split(/\n/)
      .map((x) => x.trim())
      .filter(Boolean)
      .map((x) => x.split("|").map((y) => y.trim()));
  }
  $("build").onclick = () => {
    let goals = lines($("agoals").value),
      ok =
        [
          $("adate").value,
          $("ahome").value,
          $("aaway").value,
          $("ahs").value,
          $("aas").value,
          $("acomp").value,
          $("aground").value,
        ].every(Boolean) &&
        goals.filter((x) => x[0] === $("ahome").value).length === +$("ahs").value &&
        goals.filter((x) => x[0] === $("aaway").value).length === +$("aas").value;
    $("aval").className = "valid " + (ok ? "ready" : "bad");
    $("aval").textContent = ok ? "READY TO IMPORT ✅" : "CHECK ENTRY";
    if (ok)
      $("package").textContent = JSON.stringify(
        {
          matchId: $("aid").value,
          validationStatus: "READY_TO_IMPORT",
          match: {
            category: $("acat").value,
            date: $("adate").value,
            kickoff: $("akick").value,
            homeTeam: $("ahome").value,
            awayTeam: $("aaway").value,
            homeScore: +$("ahs").value,
            awayScore: +$("aas").value,
            competition: $("acomp").value,
            round: $("around").value,
            ground: $("aground").value,
            location: $("aloc").value,
          },
          goals,
          cards: lines($("acards").value),
          homePlayers: lines($("ahxi").value),
          awayPlayers: lines($("aaxi").value),
        },
        null,
        2,
      );
  };
  document.addEventListener("click", (e) => {
    let p = e.target.closest("[data-player]");
    if (p) {
      go({ v: "player", a: p.dataset.player });
      return;
    }
    let cl = e.target.closest("[data-comp]");
    if (cl) {
      e.preventDefault();
      go({ v: "comp", a: cl.dataset.comp });
      return;
    }
    let mg = e.target.closest("[data-manager]");
    if (mg) return go({ v: "manager", a: mg.dataset.manager });
    let rf = e.target.closest("[data-referee]");
    if (rf) return go({ v: "referee", a: rf.dataset.referee });
    let gl = e.target.closest("[data-groundlink]");
    if (gl) {
      e.preventDefault();
      go({ v: "ground", a: gl.dataset.groundlink });
      return;
    }
    let a = e.target.closest('a[href^="#MATCH-"]');
    if (a && openMatch(a.getAttribute("href").slice(1))) return e.preventDefault();
    let col = e.target.closest('a[href^="#collection/"]');
    if (col) return e.preventDefault(), go({ v: "collection", a: col.getAttribute("href").split("/")[1] });
    // Clicking a match card opens its own page instead of expanding in the list
    let sm = e.target.closest("details.match > summary");
    if (sm && !e.target.closest("[data-teamlink]") && openMatch(sm.parentNode.id)) e.preventDefault();
  });
  // ---- One search box in the menu bar: finds any player, team, ground, competition or match from any page.
  // Press / to jump to it, arrow keys to move, Enter to open.
  (function siteSearch() {
    const fold = (s) =>
      String(s)
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[ıİ]/g, "i")
        .replace(/[đĐ]/g, "d")
        .replace(/[øØ]/g, "o")
        .replace(/ß/g, "ss")
        .toLowerCase()
        .replace(/ \(b\. \d{4}\)/, "");
    let teamN = {},
      groundN = {},
      compN = {};
    DB.matches.forEach((m) => {
      teamN[m.home] = (teamN[m.home] || 0) + 1;
      teamN[m.away] = (teamN[m.away] || 0) + 1;
      groundN[m.stadium] = (groundN[m.stadium] || 0) + 1;
      let k = cKey(m);
      compN[k] = (compN[k] || 0) + 1;
    });
    DB.grounds.forEach((g) => (groundN[g.stadium] ||= 0));
    const IDX = [
      ...DB.players.map((p) => ({ k: "player", name: p.name, n: p.cov.length + p.opp.length, sub: (n) => `${n} game${n === 1 ? "" : "s"} seen`, go: { v: "player", a: p.name } })),
      ...Object.entries(MANAGERS).map(([t, g]) => ({ k: "manager", name: t, n: g.length, sub: (n) => `${n} game${n === 1 ? "" : "s"} seen in charge`, go: { v: "manager", a: t } })),
      ...Object.entries(REFEREES).map(([t, g]) => ({ k: "referee", name: t, n: g.length, sub: (n) => `${n} game${n === 1 ? "" : "s"} refereed`, go: { v: "referee", a: t } })),
      ...Object.entries(teamN).map(([t, n]) => ({ k: "team", name: t, n, sub: (n) => `${n} game${n === 1 ? "" : "s"}`, go: { v: "teams", q: t }, icon: crest(t) })),
      ...Object.entries(groundN).map(([g, n]) => ({ k: "ground", name: g, n, sub: (n) => (n ? `${n} visit${n === 1 ? "" : "s"}` : "not visited yet"), go: { v: "ground", a: g } })),
      ...Object.entries(compN).map(([c, n]) => ({ k: "comp", name: c, n, sub: (n) => `${n} game${n === 1 ? "" : "s"}`, go: { v: "comp", a: c } })),
    ].map((x) => ({ ...x, f: fold(x.name) }));
    const MIDX = DB.matches.map((m) => ({ m, f: fold(`${m.home} ${m.away} ${m.date} ${m.season} ${compLabel(m)} ${m.stadium} ${m.id}`) }));
    const KIND = { player: ["👕", "Players"], manager: ["👔", "Managers"], referee: ["⚖️", "Referees"], team: ["🛡️", "Teams"], ground: ["🏟️", "Grounds"], comp: ["🏆", "Competitions"], match: ["⚽", "Matches"] };
    $("nav").querySelector(".add").insertAdjacentHTML(
      "beforebegin",
      `<div class="ss" id="ss"><input id="ssq" type="search" placeholder="Search people, teams, games…" autocomplete="off" aria-label="Search the site"><kbd>/</kbd><div class="ss-res hide" id="ssr" role="listbox"></div></div>`,
    );
    let q = $("ssq"),
      res = $("ssr"),
      hits = [],
      sel = 0;
    function find(text) {
      let t = fold(text).trim(),
        toks = t.split(/\s+/).filter(Boolean);
      if (!t) return [];
      let score = (x) => {
          if (x.f === t) return 1000;
          if (x.f.startsWith(t)) return 500;
          if (x.f.split(/[\s-]+/).some((w) => w.startsWith(t))) return 300;
          if (toks.every((w) => x.f.includes(w))) return 100;
          return 0;
        },
        out = [];
      for (let k of ["team", "player", "manager", "referee", "ground", "comp"]) {
        out.push(
          ...IDX.filter((x) => x.k === k)
            .map((x) => [score(x), x])
            .filter((s) => s[0])
            .sort((a, b) => b[0] - a[0] || b[1].n - a[1].n || a[1].name.localeCompare(b[1].name))
            .slice(0, k === "player" ? 6 : 4)
            .map((s) => ({ ...s[1], s: s[0] })),
        );
      }
      // matches: every word must appear (e.g. "villa 2026", "barcelona", "boxing day" won't, "26 dec" will)
      if (toks.length > 1 || /\d/.test(t) || out.length < 3)
        out.push(
          ...MIDX.filter((x) => toks.every((w) => x.f.includes(w)))
            .sort((a, b) => b.m.iso.localeCompare(a.m.iso))
            .slice(0, 5)
            .map(({ m }) => ({ k: "match", name: `${m.home} ${m.hs}–${m.as} ${m.away}`, sub: () => `${m.date} · ${compLabel(m)}`, go: { v: "match", a: m.id }, m })),
        );
      return out;
    }
    function show() {
      hits = find(q.value);
      sel = 0;
      if (!q.value.trim()) return res.classList.add("hide");
      let last = "";
      res.innerHTML = hits.length
        ? hits
            .map((h, i) => {
              let head = h.k !== last ? `<div class="ss-h">${KIND[h.k][1]}</div>` : "";
              last = h.k;
              let ic = h.k === "team" ? crest(h.name) : h.k === "match" ? `${crest(h.m.home)}${crest(h.m.away)}` : `<span class="ss-i">${KIND[h.k][0]}</span>`;
              return `${head}<div class="ss-row${i === sel ? " on" : ""}" data-ssi="${i}" role="option">${ic}<span><b>${E(h.name)}</b><span class="sub">${E(h.sub(h.n))}</span></span></div>`;
            })
            .join("")
        : `<div class="ss-none">Nothing found for “${E(q.value)}”</div>`;
      res.classList.remove("hide");
    }
    function pick(i) {
      let h = hits[i];
      if (!h) return;
      res.classList.add("hide");
      q.value = "";
      q.blur();
      go(h.go);
    }
    q.addEventListener("input", show);
    q.addEventListener("focus", () => q.value && show());
    q.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        sel = (sel + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % Math.max(1, hits.length);
        res.querySelectorAll(".ss-row").forEach((r) => r.classList.toggle("on", +r.dataset.ssi === sel));
        res.querySelector(".ss-row.on")?.scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter") pick(sel);
      else if (e.key === "Escape") res.classList.add("hide"), q.blur();
    });
    res.addEventListener("mousedown", (e) => {
      let r = e.target.closest("[data-ssi]");
      if (r) e.preventDefault(), pick(+r.dataset.ssi);
    });
    q.addEventListener("blur", () => setTimeout(() => res.classList.add("hide"), 150));
    document.addEventListener("keydown", (e) => {
      if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) e.preventDefault(), q.focus();
    });
  })();
  // ---- Match page: every game gets its own page, opened from any match card or link
  const ALLM = [...DB.matches].sort((a, b) => a.iso.localeCompare(b.iso) || a.id.localeCompare(b.id));
  function openMatch(id) {
    if (!MID[id]) return false;
    go({ v: "match", a: id });
    return true;
  }
  function matchPage(m) {
    let i = ALLM.indexOf(m),
      prev = ALLM[i - 1],
      next = ALLM[i + 1],
      evs = [...(m.events || [])]
        .filter((x) => x.min !== "" || x.icon === "⚽")
        .sort((a, b) => mk(a.min) - mk(b.min)),
      atGround = ALLM.filter((x) => x.stadium === m.stadium),
      nGround = atGround.indexOf(m) + 1,
      h2h = ALLM.filter(
        (x) =>
          x !== m && ((x.home === m.home && x.away === m.away) || (x.home === m.away && x.away === m.home)),
      ).reverse(),
      hw = 0,
      dr = 0,
      aw = 0,
      tone = m.cov ? m.wdl : "N",
      fact = (l, v) => (v || v === 0 ? `<div><span>${l}</span><b>${v}</b></div>` : ""),
      scorers = (t) => {
        let g = {};
        evs
          .filter((x) => x.icon === "⚽" && x.team === t)
          .forEach((x) => {
            let k = x.player + (x.og ? " (og)" : "");
            (g[k] ||= []).push(`${E(x.min)}′${x.pen ? " (pen)" : ""}`);
          });
        return Object.entries(g)
          .map(([n, mins]) => `<span>⚽ ${E(n)} ${mins.join(", ")}</span>`)
          .join("");
      },
      shootout = () => {
        let so = SHOOTOUTS[m.id];
        if (!so || !so.kicks?.length) return "";
        let hk = so.kicks.filter((k) => k.team === m.home),
          ak = so.kicks.filter((k) => k.team === m.away),
          first = so.kicks[0].team,
          hsc = 0,
          asc = 0,
          kick = (k) =>
            k
              ? `<div class="so-k ${k.scored ? "ok" : "miss"}"><span class="so-i">${k.scored ? "✓" : "✗"}</span><span><b>${plink(k.player)}</b>${k.note ? `<span class="sub">${E(k.note)}</span>` : ""}</span></div>`
              : `<div class="so-k none"><span class="sub">Not needed</span></div>`,
          rows = [];
        for (let r = 0; r < Math.max(hk.length, ak.length); r++) {
          let h = hk[r],
            a = ak[r];
          if (h?.scored) hsc++;
          if (a?.scored) asc++;
          rows.push(
            `<div class="so-row${r >= 5 ? " sd" : ""}">${kick(h)}<div class="so-n"><span class="sub">${r >= 5 ? "Sudden death" : "Round " + (r + 1)}</span><b>${hsc}–${asc}</b></div>${kick(a)}</div>`,
          );
        }
        return `<h3 class="sec">Penalty shootout</h3><div class="so"><div class="so-row so-head"><div>${crest(m.home)}<b>${E(m.home)}</b><span class="so-dots">${hk.map((k) => `<i class="${k.scored ? "ok" : "miss"}"></i>`).join("")}</span></div><div class="so-n"><b>${hsc}–${asc}</b></div><div>${crest(m.away)}<b>${E(m.away)}</b><span class="so-dots">${ak.map((k) => `<i class="${k.scored ? "ok" : "miss"}"></i>`).join("")}</span></div></div>${rows.join("")}<p class="sub so-foot">${E(m.shootout || "")}. ${E(first)} took the first kick. Sources: ${so.sources.map(E).join("; ")}.</p></div>`;
      },
      nav = (x, dir) =>
        x
          ? `<a class="mp-nav ${dir}" href="#${x.id}"><span class="sub">${dir === "prev" ? "← Previous game I saw" : "Next game I saw →"}</span><b>${E(x.home)} ${x.hs}–${x.as} ${E(x.away)}</b><span class="sub">${E(nice(x.iso))}</span></a>`
          : "<span></span>",
      mrow = (x) =>
        `<a class="pm-row ${x.cov ? x.wdl : ""}" href="#${x.id}"><span class="pm-date">${E(nice(x.iso))}${pcam(x)}<span class="sub">${E(compLabel(x))}</span></span><span class="pm-t mh">${E(x.home)}${crest(x.home)}</span><span class="pm-score">${x.hs}–${x.as}</span><span class="pm-t">${crest(x.away)}${E(x.away)}</span><span class="pm-role"><span class="sub">${E(x.stadium)}</span>${x.cov ? `<span class="chip ${x.wdl}">${x.wdl}</span>` : ""}</span></a>`;
    [m, ...h2h].forEach((x) => {
      let hs = x.home === m.home ? +x.hs : +x.as,
        as = x.home === m.home ? +x.as : +x.hs;
      hs > as ? hw++ : hs < as ? aw++ : dr++;
    });
    tab("match");
    $("match").innerHTML =
      `<div class="mp-hero t-${tone}"><div class="mp-meta">${compLink(m, m.competition)}${m.round ? " · " + E(m.round) : ""}</div><div class="mp-board"><div class="mp-team">${crest(m.home, "xl")}<b>${teamLink(m.home)}</b><span class="mp-sc">${scorers(m.home)}</span></div><div class="mp-score">${m.hs}<span>–</span>${m.as}${m.shootout ? `<div class="mp-pens">${E(pens(m))}</div>` : ""}${m.cov ? `<div class="mp-res">${{ W: "Coventry won", D: "Draw", L: "Coventry lost" }[m.wdl] || ""}</div>` : ""}</div><div class="mp-team">${crest(m.away, "xl")}<b>${teamLink(m.away)}</b><span class="mp-sc">${scorers(m.away)}</span></div></div><div class="mp-meta">${E(nice(m.iso))}${m.kickoff ? " · " + E(m.kickoff) : ""} · ${gLink(m.stadium)}, ${E(m.location)}${m.neutral ? (m.groundClub === m.home ? " · tournament game, not a home game" : " · neutral venue") : m.cov && m.groundClub && m.home === "Coventry City" ? " · Coventry home game" : ""}</div></div>` +
      `<div class="mp-facts">${fact("Attendance", +m.attendance ? Number(m.attendance).toLocaleString() : "")}${fact("Referee", m.referee ? rfLink(m.referee) : "")}${fact("My game number", `${i + 1} of ${ALLM.length}`)}${fact("Visit to this ground", nGround === 1 ? "First ever ⭐" : `${nGround}${["th", "st", "nd", "rd"][(nGround % 100 > 10 && nGround % 100 < 14) || nGround % 10 > 3 ? 0 : nGround % 10]}`)}${fact("Round trip", +m.miles ? `${Number(m.miles).toLocaleString()} miles` : "")}</div>` +
      shootout() +
      (MPHOTOS[m.id]?.length
        ? ((LB.groups[m.id] = MPHOTOS[m.id]),
          `<h3 class="sec">📷 My photos (${MPHOTOS[m.id].length})</h3>${photoGrid(MPHOTOS[m.id], m.id)}`)
        : "") +
      (MVIDEOS[m.id] || [])
        .map(
          (v) =>
            `<h3 class="sec">🎥 My video</h3><figure style="margin:0;max-width:640px"><video controls playsinline preload="none" poster="${EA(v.poster)}" src="${EA(v.src)}" style="display:block;width:100%;aspect-ratio:16/9;border-radius:8px;background:#000"></video>${v.caption ? `<figcaption class="sub">${E(v.caption)}</figcaption>` : ""}</figure>`,
        )
        .join("") +
      keepsakes(m) +
      `<div class="mp-cols"><div><h3 class="sec">Match timeline</h3><div class="mp-tl">${
        evs
          .map((x) => {
            let home = x.team === m.home;
            return `<div class="tl ${home ? "h" : "a"}"><div class="tl-side">${home ? `<span>${x.player ? (x.staff ? `${E(x.player)} (${x.staff})` : plink(x.player)) : ""}${x.pen ? " (pen)" : ""}${x.og ? " (og)" : ""}</span><span class="tl-i">${x.icon}</span>` : ""}</div><div class="tl-min">${E(x.min) || "–"}′</div><div class="tl-side">${home ? "" : `<span class="tl-i">${x.icon}</span><span>${x.player ? (x.staff ? `${E(x.player)} (${x.staff})` : plink(x.player)) : ""}${x.pen ? " (pen)" : ""}${x.og ? " (og)" : ""}</span>`}</div></div>`;
          })
          .join("") || '<p class="sub">No goals or cards recorded.</p>'
      }</div></div><div><h3 class="sec">Seen these two ${h2h.length + 1} time${h2h.length ? "s" : ""}</h3><div class="mp-h2h"><div><b>${hw}</b><span>${E(m.home)} wins</span></div><div><b>${dr}</b><span>Draws</span></div><div><b>${aw}</b><span>${E(m.away)} wins</span></div></div>${h2h.length ? `<div class="pm-list">${h2h.slice(0, 8).map(mrow).join("")}</div>${h2h.length > 8 ? `<p class="sub">and ${h2h.length - 8} more</p>` : ""}` : '<p class="sub">The only time you\'ve seen these two play each other.</p>'}</div></div>` +
      `<h3 class="sec">Lineups</h3><div class="lineups">${lu(m, m.home, m.hp || [])}${lu(m, m.away, m.ap || [])}</div>` +
      `<div class="mp-navs">${nav(prev, "prev")}${nav(next, "next")}</div>`;
    window.scrollTo(0, 0);
  }
  // ---- Ground page: a full page for one ground, opened from any ground name
  function gLink(st, text = st) {
    return st && isGround(st) ? `<span class="link" data-groundlink="${EA(st)}">${E(text)}</span>` : E(text || "");
  }
  function isGround(st) {
    return DB.matches.some((m) => m.stadium === st) || DB.grounds.some((g) => g.stadium === st);
  }
  function groundPage(st) {
    let ms = ALLM.filter((m) => m.stadium === st),
      newest = [...ms].reverse(),
      cov = ms.filter((m) => m.category === "Coventry City game"),
      g92 = DB.grounds.filter((g) => g.stadium === st),
      hist = (DB.historic || []).find((h) => h.ground === st),
      neutral = ms.length && ms.every((m) => m.neutral && !m.groundClub),
      homeCount = {};
    // Neutral games don't say whose ground it is, so leave them out of the guess
    ms.filter((m) => !m.neutral).forEach((m) => (homeCount[m.home] = (homeCount[m.home] || 0) + 1));
    // Clubs that play here: the 92 list first, then Historic Grounds, then whoever is usually the home side
    let clubs = g92.map((g) => g.club);
    if (!clubs.length && hist) clubs = [hist.status.split("•")[0].trim()].filter(Boolean);
    if (!clubs.length && !neutral) {
      let top = Object.entries(homeCount).sort((a, b) => b[1] - a[1])[0];
      let own = ms.filter((m) => !m.neutral).length;
      if (top && top[1] * 2 > own) clubs = [top[0].replace(/ (U\d+|Under[- ]\d+).*$/i, "")];
      if (!clubs.length) clubs = [...new Set(ms.map((m) => m.groundClub).filter(Boolean))];
    }
    let t = { W: 0, D: 0, L: 0 },
      gf = 0,
      ga = 0;
    cov.forEach((m) => {
      t[m.wdl]++;
      gf += +m.cg;
      ga += +m.og;
    });
    let goals = ms.reduce((a, m) => a + +m.hs + +m.as, 0),
      att = ms.filter((m) => +m.attendance),
      big = [...att].sort((a, b) => b.attendance - a.attendance)[0],
      avg = att.length ? Math.round(att.reduce((a, m) => a + +m.attendance, 0) / att.length) : 0,
      miles = ms.reduce((a, m) => a + (+m.miles || 0), 0),
      scorers = {},
      teamsSeen = {};
    ms.forEach((m) => {
      [m.home, m.away].forEach((x) => (teamsSeen[x] = (teamsSeen[x] || 0) + 1));
      (Array.isArray(m.events) ? m.events : [])
        .filter((e) => e.icon === "⚽" && !e.og && e.player && !/not (yet )?identified|^unknown/i.test(e.player))
        .forEach((e) => {
          let s = (scorers[e.player] ||= { n: 0, teams: {}, games: new Set() });
          s.n++;
          s.teams[e.team] = (s.teams[e.team] || 0) + 1;
          s.games.add(m.id);
        });
    });
    let top = Object.entries(scorers)
        .sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0]))
        .slice(0, 10),
      tseen = Object.entries(teamsSeen)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 10),
      margin = (m) => +m.cg - +m.og,
      bestW = [...cov].sort((a, b) => margin(b) - margin(a) || b.cg - a.cg)[0],
      worstL = [...cov].sort((a, b) => margin(a) - margin(b) || b.og - a.og)[0],
      most = [...ms].sort((a, b) => b.hs + b.as - (a.hs + a.as))[0],
      g = g92[0] || {},
      loc = ms[0]?.location || g.city || "",
      dec = t.W + t.D + t.L,
      row = (m) =>
        `<a class="pm-row ${m.cov ? m.wdl : ""}" href="#${m.id}"><span class="pm-date">${E(nice(m.iso))}${pcam(m)}<span class="sub">${E(compLabel(m))}</span></span><span class="pm-t mh">${E(m.home)}${crest(m.home)}</span><span class="pm-score">${m.hs}–${m.as}</span><span class="pm-t">${crest(m.away)}${E(m.away)}</span><span class="pm-role">${+m.attendance ? `<span class="sub">${Number(m.attendance).toLocaleString()}</span>` : ""}${m.cov ? `<span class="chip ${m.wdl}">${m.wdl}</span>` : ""}</span></a>`,
      rec = (label, m, note) =>
        m
          ? `<a class="gp-rec" href="#${m.id}"><span class="sub">${label}</span><b>${E(m.home)} ${m.hs}–${m.as} ${E(m.away)}</b><span class="sub">${E(nice(m.iso))}${note ? " · " + note : ""}</span></a>`
          : "",
      nextUp = (DB.upcoming || []).find((x) => x.ground === st && parseDay(x.date) >= new Date().setHours(0, 0, 0, 0));
    // My own match photos from every game here, newest game first (opened in the viewer)
    let gPics = newest.flatMap((m) =>
      (MPHOTOS[m.id] || []).map((p) => ({ ...p, label: `${nice(m.iso)} · ${m.home} ${m.hs}–${m.as} ${m.away}`, match: m.id })),
    );
    LB.groups["g:" + st] = gPics;
    tab("ground");
    markTab("grounds");
    let ph = GPHOTOS[st],
      photo = ph
        ? `<figure class="gp-photo"><img src="${EA(ph.src)}" alt="${EA(st.replace(/\s*\(.*?\)/g, ""))}" loading="lazy" onerror="this.closest('figure').remove()"><figcaption>${ph.own ? "My photo" : `Photo: <a href="https://commons.wikimedia.org/wiki/File:${encodeURIComponent(ph.file)}" target="_blank" rel="noopener">${E(ph.author || "Wikimedia Commons")}</a>${ph.licence ? ` · ${ph.licence_url ? `<a href="${EA(ph.licence_url)}" target="_blank" rel="noopener">${E(ph.licence)}</a>` : E(ph.licence)}` : ""} · via Wikimedia Commons`}</figcaption></figure>`
        : "";
    $("ground").innerHTML =
      photo +
      `<div class="pp-hero gp-hero${clubs.some(isCov) ? " cov" : ""}"><span class="av gp-ico">🏟️</span><div class="pp-id"><h2>${E(st.replace(/\s*\(Demolished\)/i, ""))}</h2><div class="sub">${E(loc)}${g.capacity ? ` · capacity ${Number(g.capacity).toLocaleString()}` : ""}${g.league ? ` · ${E(g.league)}` : ""}${/Demolished/i.test(st) || /Demolished/i.test(hist?.status || "") ? " · Demolished" : ""}${neutral ? " · Neutral venue" : ""}</div>${clubs.length ? `<div class="pp-teams">${clubs.map((c) => `<span class="pp-team" data-teamlink="${EA(c)}">${crest(c)}${E(c)}</span>`).join("")}</div>` : ""}<div class="sub">${ms.length ? `First visit ${E(nice(ms[0].iso))} · last visit ${E(nice(ms.at(-1).iso))}` : "Not visited yet"}${nextUp ? ` · next visit ${E(nextUp.date)}` : ""}</div></div></div>` +
      (ms.length
        ? statCards([
            [ms.length, "Games seen here", "👀", `${cov.length} Coventry first-team game${cov.length === 1 ? "" : "s"}`],
            [
              dec ? `${t.W}-${t.D}-${t.L}` : "–",
              "Coventry W-D-L here",
              "📊",
              dec ? `${Math.round((100 * t.W) / dec)}% won · goals ${gf}–${ga}` : "No Coventry first-team games",
            ],
            [goals, "Goals seen", "⚽", `${(goals / ms.length).toFixed(1)} a game`],
            [
              big ? Number(big.attendance).toLocaleString() : "–",
              "Biggest crowd",
              "👥",
              avg ? `average ${avg.toLocaleString()}` : "",
            ],
            [
              miles ? miles.toLocaleString() : "–",
              "Miles travelled here",
              "🚗",
              ms[0]?.miles ? `${Number(ms[0].miles).toLocaleString()} a round trip` : "",
            ],
          ])
        : "") +
      (cov.length
        ? `<div class="form-wrap"><b>Coventry results here</b><div class="form">${cov
            .map(
              (m) =>
                `<a class="fchip ${m.wdl}" href="#${m.id}" title="${EA(m.date)} · ${E(m.home)} ${m.hs}–${m.as} ${E(m.away)}">${m.wdl}</a>`,
            )
            .join("")}</div><span class="sub">oldest → newest</span></div>`
        : "") +
      (gPics.length
        ? `<h3 class="sec">📷 My photos here (${gPics.length})</h3>${photoGrid(gPics, "g:" + st, 21)}`
        : "") +
      (ms.length
        ? `<div class="pp-cols"><div>` +
          (cov.length || most
            ? `<h3 class="sec">Games to remember</h3><div class="gp-recs">${rec("Coventry's biggest win here", bestW && margin(bestW) > 0 ? bestW : null)}${rec("Coventry's heaviest defeat here", worstL && margin(worstL) < 0 ? worstL : null)}${rec("Most goals in a game", most, `${most.hs + most.as} goals`)}${rec("Biggest crowd", big, big ? Number(big.attendance).toLocaleString() : "")}</div>`
            : "") +
          `<h3 class="sec">Every game I've seen here (${ms.length})</h3><div class="pm-list">${newest.map(row).join("")}</div></div>` +
          `<aside>${top.length ? `<h3 class="sec">Top scorers here</h3><div class="gp-list">${top
            .map(([p, s], i) => {
              // A player who scored here for more than one side shows every team, most goals first, with the split
              let tm = Object.entries(s.teams).sort((a, b) => b[1] - a[1]),
                multi = tm.length > 1;
              return `<div class="gp-li"><span class="gp-n">${i + 1}</span><span class="gp-crests">${tm.map(([t]) => crest(t)).join("")}</span><span class="gp-who">${plink(p)}${tm.map(([t, n]) => `<span class="sub">${E(t)}${multi ? ` · ${n}` : ""}</span>`).join("")}</span><b>${s.n}</b></div>`;
            })
            .join("")}</div>` : ""}` +
          `<h3 class="sec">Teams I've seen here</h3><div class="gp-list">${tseen.map(([tm, n]) => `<div class="gp-li">${crest(tm)}<span class="gp-who">${teamLink(tm)}</span><b>${n}</b></div>`).join("")}</div></aside></div>`
        : `<p>I haven't been to ${E(st)} yet.</p>`);
    window.scrollTo(0, 0);
  }
  // ---- Competition page: a full page for one competition, opened from any competition name.
  // Names are grouped like Stats › Competitions (League Cup = EFL Cup, play-offs on their own);
  // a domestic name used in more than one country gets the country added ("First Division (Cyprus)").
  function compCountries() {
    if (compCountries.c) return compCountries.c;
    let c = {};
    DB.matches.forEach((m) => {
      let n = compName(m);
      if (!isIntlComp(n)) (c[n] ||= new Set()).add(leagueLand(m));
    });
    return (compCountries.c = c);
  }
  // Welsh clubs play in the English leagues and cups, so Wales counts as England here
  function leagueLand(m) {
    let c = matchCountry(m);
    return c === "Wales" ? "England" : c;
  }
  function cKey(m) {
    let n = compName(m);
    return compCountries()[n]?.size > 1 ? `${n} (${leagueLand(m)})` : n;
  }
  function compLink(m, text = compLabel(m)) {
    return m && (m.competition || "") ? `<span class="link" data-comp="${EA(cKey(m))}">${E(text)}</span>` : E(text || "");
  }
  function isComp(k) {
    return DB.matches.some((m) => cKey(m) === k);
  }
  function compPage(key, mode) {
    let every = ALLM.filter((m) => cKey(m) === key),
      covAll = every.filter((m) => m.category === "Coventry City game");
    mode = covAll.length ? mode || "senior" : "all";
    let ms = mode === "all" ? every : covAll,
      newest = [...ms].reverse(),
      cov = ms.filter((m) => m.category === "Coventry City game"),
      t = tally(cov),
      goals = ms.reduce((a, m) => a + +m.hs + +m.as, 0),
      att = ms.filter((m) => +m.attendance),
      big = [...att].sort((a, b) => b.attendance - a.attendance)[0],
      avg = att.length ? Math.round(att.reduce((a, m) => a + +m.attendance, 0) / att.length) : 0,
      grounds = [...group(ms, (m) => m.stadium)].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])),
      teamsSeen = {},
      scorers = {};
    ms.forEach((m) => {
      [m.home, m.away]
        .filter((x) => mode === "all" || !isCov(x))
        .forEach((x) => (teamsSeen[x] = (teamsSeen[x] || 0) + 1));
      (Array.isArray(m.events) ? m.events : [])
        .filter((e) => e.icon === "⚽" && !e.og && e.player && !/not (yet )?identified|^unknown/i.test(e.player))
        .forEach((e) => {
          let s = (scorers[e.player] ||= { n: 0, teams: {} });
          s.n++;
          s.teams[e.team] = (s.teams[e.team] || 0) + 1;
        });
    });
    let top = Object.entries(scorers)
        .sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0]))
        .slice(0, 10),
      tseen = Object.entries(teamsSeen)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 10),
      margin = (m) => +m.cg - +m.og,
      bestW = [...cov].sort((a, b) => margin(b) - margin(a) || b.cg - a.cg)[0],
      worstL = [...cov].sort((a, b) => margin(a) - margin(b) || b.og - a.og)[0],
      most = [...ms].sort((a, b) => b.hs + b.as - (a.hs + a.as))[0],
      countries = [...new Set(every.map(matchCountry))],
      intl = isIntlComp(compName(every[0] || {})),
      seasonsIn = [...group(ms, (m) => m.season)],
      row = (m) =>
        `<a class="pm-row ${m.cov ? m.wdl : ""}" href="#${m.id}"><span class="pm-date">${E(nice(m.iso))}${pcam(m)}<span class="sub">${E(m.round || compLabel(m))}</span></span><span class="pm-t mh">${E(m.home)}${crest(m.home)}</span><span class="pm-score">${m.hs}–${m.as}</span><span class="pm-t">${crest(m.away)}${E(m.away)}</span><span class="pm-role"><span class="sub">${E(m.stadium)}</span>${m.cov ? `<span class="chip ${m.wdl}">${m.wdl}</span>` : ""}</span></a>`,
      rec = (label, m, note) =>
        m
          ? `<a class="gp-rec" href="#${m.id}"><span class="sub">${label}</span><b>${E(m.home)} ${m.hs}–${m.as} ${E(m.away)}</b><span class="sub">${E(nice(m.iso))}${note ? " · " + note : ""}</span></a>`
          : "",
      n = (x, w) => `${x} ${w}${x === 1 ? "" : "s"}`;
    tab("comp");
    markTab("stats");
    let sameKey = $("comp").dataset.key === key;
    $("comp").dataset.key = key;
    $("comp").innerHTML =
      `<div class="pp-hero cp-hero${covAll.length ? " cov" : ""}"><span class="av gp-ico">${intl ? (/UEFA|Euro/i.test(key) ? "🇪🇺" : "🌍") : "🏆"}</span><div class="pp-id"><h2>${E(key)}</h2><div class="sub">${E(countries.join(", "))} · ${n(every.length, "game")} seen in all${covAll.length ? `, ${covAll.length} of them Coventry first-team` : ""}</div><div class="sub">${every.length ? `First game ${E(nice(every[0].iso))} · latest ${E(nice(every.at(-1).iso))}` : ""}</div></div></div>` +
      `<div class="tools cp-mode"><div class="tabs" style="margin:0">${[
        ["senior", `Coventry senior only (${covAll.length})`],
        ["all", `All games (${every.length})`],
      ]
        .map(
          ([k, l]) =>
            `<button class="${k === mode ? "on" : ""}" data-cmode="${k}"${k === "senior" && !covAll.length ? ' disabled title="No Coventry first-team games in this competition"' : ""}>${l}</button>`,
        )
        .join("")}</div><span class="sub" style="align-self:center">${
        mode === "senior"
          ? "Coventry City first-team games only"
          : covAll.length
            ? "Every game I've seen in this competition, Coventry or not"
            : "No Coventry first-team games in this competition, so every game is shown"
      }</span></div>` +
      statCards([
        [ms.length, "Games seen", "👀", mode === "all" ? `${cov.length} Coventry first-team · ${ms.length - cov.length} other` : `${n(seasonsIn.length, "season")}`],
        [
          cov.length ? `${t.w}-${t.d}-${t.l}` : "–",
          "Coventry W-D-L",
          "📊",
          cov.length ? `${Math.round(100 * t.pct)}% won · goals ${t.gf}–${t.ga}` : "No Coventry first-team games",
        ],
        [goals, "Goals seen", "⚽", ms.length ? `${(goals / ms.length).toFixed(1)} a game` : ""],
        [big ? Number(big.attendance).toLocaleString() : "–", "Biggest crowd", "👥", avg ? `average ${avg.toLocaleString()}` : ""],
        [grounds.length, "Grounds", "🏟️", n(Object.keys(teamsSeen).length, mode === "all" ? "team" : "opponent")],
      ]) +
      (cov.length
        ? `<div class="form-wrap"><b>Coventry results</b><div class="form">${cov
            .map(
              (m) =>
                `<a class="fchip ${m.wdl}" href="#${m.id}" title="${EA(m.date)} · ${EA(m.home)} ${m.hs}–${m.as} ${EA(m.away)}">${m.wdl}</a>`,
            )
            .join("")}</div><span class="sub">oldest → newest</span></div>`
        : "") +
      `<div class="pp-cols"><div>` +
      `<h3 class="sec">Games to remember</h3><div class="gp-recs">${rec("Coventry's biggest win", bestW && margin(bestW) > 0 ? bestW : null)}${rec("Coventry's heaviest defeat", worstL && margin(worstL) < 0 ? worstL : null)}${rec("Most goals in a game", most, most ? `${most.hs + most.as} goals` : "")}${rec("Biggest crowd", big, big ? Number(big.attendance).toLocaleString() : "")}</div>` +
      (seasonsIn.length > 1
        ? cov.length && mode === "senior"
          ? chart(
              "Coventry record by season",
              seasonsIn.map(([s, x]) => wdlRow(s, tally(x))),
              { legend: wdlLegend() },
            )
          : chart(
              "Games seen by season",
              seasonsIn.map(([s, x]) => ({ label: s, parts: [["B", x.length]], value: n(x.length, "game") })),
            )
        : "") +
      `<h3 class="sec">Every game I've seen (${ms.length})</h3><div class="pm-list">${newest.map(row).join("")}</div></div>` +
      `<aside>${
        top.length
          ? `<h3 class="sec">Top scorers</h3><div class="gp-list">${top
              .map(([p, s], i) => {
                let tm = Object.entries(s.teams).sort((a, b) => b[1] - a[1]),
                  multi = tm.length > 1;
                return `<div class="gp-li"><span class="gp-n">${i + 1}</span><span class="gp-crests">${tm.map(([x]) => crest(x)).join("")}</span><span class="gp-who">${plink(p)}${tm.map(([x, k]) => `<span class="sub">${E(x)}${multi ? ` · ${k}` : ""}</span>`).join("")}</span><b>${s.n}</b></div>`;
              })
              .join("")}</div>`
          : ""
      }` +
      (tseen.length
        ? `<h3 class="sec">${mode === "all" ? "Teams I've seen most" : "Opponents I've seen most"}</h3><div class="gp-list">${tseen.map(([tm, k]) => `<div class="gp-li">${crest(tm)}<span class="gp-who">${teamLink(tm)}</span><b>${k}</b></div>`).join("")}</div>`
        : "") +
      `<h3 class="sec">Grounds</h3><div class="gp-list">${grounds
        .slice(0, 10)
        .map(([g, x]) => `<div class="gp-li"><span class="gp-who">${gLink(g)}<span class="sub">${E(x[0].location || "")}</span></span><b>${x.length}</b></div>`)
        .join("")}${grounds.length > 10 ? `<div class="gp-li sub">and ${grounds.length - 10} more</div>` : ""}</div></aside></div>`;
    if (!sameKey) window.scrollTo(0, 0);
  }
  $("comp").onclick = (e) => {
    let b = e.target.closest("[data-cmode]");
    if (b && !b.disabled) return go({ v: "comp", a: $("comp").dataset.key, m: b.dataset.cmode });
    let t = e.target.closest("[data-teamlink]");
    if (t) go({ v: "teams", q: t.dataset.teamlink });
  };
  $("ground").onclick = (e) => {
    let t = e.target.closest("[data-teamlink]");
    if (t) go({ v: "teams", q: t.dataset.teamlink });
  };
  $("match").onclick = (e) => {
    let t = e.target.closest("[data-teamlink]");
    if (t) {
      return go({ v: "teams", q: t.dataset.teamlink });
    }
  };
  // ---- My Years tab: a review of each calendar year (January to December), worked out from the matches,
  // so the newest year fills in as games are added. Figures count Coventry first-team games only (Carl's
  // rule for season figures); youth and other games that year are listed separately underneath.
  const YEARS = [...new Set(ALLM.map((m) => m.iso.slice(0, 4)))].sort().reverse();
  function yearSoFar(y) {
    return +y === new Date().getFullYear();
  }
  function yearGames(y) {
    return seniorAsc.filter((m) => m.iso.startsWith(y));
  }
  function yearMiles(ms) {
    return ms.reduce((a, m) => a + (+m.miles || 0), 0);
  }
  function plural(n, w) {
    return `${n.toLocaleString()} ${w}${n === 1 ? "" : "s"}`;
  }
  // ---- My collection: every ticket stub, programme cover and match photo, each kind on its own page
  // (#collection/tickets, /programmes, /seasons, /photos), in the My Collection tab. /checklist lists the
  // Coventry programmes Carl has and those missing, /photocheck every game with and without match photos.
  // The season picker shows everything together, everything under season headings, or one season.
  // Coventry games (first team and youth) come first, then every other game in a section of its own.
  let colSeason = "";
  function collectionPics(k, m) {
    return [COLLECTION[k].pics()[m.id] || []].flat().filter((p) => !p.shared);
  }
  function collectionGames(k) {
    return ALLM.filter((m) => collectionPics(k, m).length);
  }
  // Pictures, not games: a game can have several photos
  function collectionCount(k) {
    if (k === "checklist") return `${CHECKLIST.owned.length} of ${seniorAsc.length}`;
    if (k === "photocheck") return `${ALLM.filter(hasPhotos).length} of ${ALLM.length}`;
    let pics = COLLECTION[k].pics();
    if (k === "seasons") return pics.length;
    return collectionGames(k).reduce((n, m) => n + collectionPics(k, m).length, 0);
  }
  function collectionNav(k) {
    return `<h2>My Collection</h2><div class="col-nav">${Object.keys(COLLECTION)
      .map((x) => `<a class="btn${x === k ? " on" : ""}" href="#collection/${x}"${x === k ? ' aria-current="page"' : ""}>${COLLECTION[x].icon} ${COLLECTION[x].title} (${collectionCount(x)})</a>`)
      .join("")}</div>`;
  }
  // Every Coventry first-team game by season, each marked as have or missing
  let checkShow = "all";
  // "Manchester United won 4–2 on penalties" -> "2–4 Pens", in the same order as the score,
  // so the match page banner stays narrow. Any other wording is shown as it is.
  function pens(m) {
    let x = /^(.+) won (\d+)–(\d+) on penalties$/.exec(m.shootout || "");
    if (!x || ![m.home, m.away].includes(x[1])) return m.shootout || "";
    return x[1] === m.home ? `${x[2]}–${x[3]} Pens` : `${x[3]}–${x[2]} Pens`;
  }
  // Was this Coventry game at home, away or on neutral ground? Every home and away count uses this,
  // because Coventry are often named as the home team at Wembley.
  function place(m) {
    return m.neutral || m.stadium === "Wembley Stadium" ? "neutral" : m.home === "Coventry City" ? "home" : "away";
  }
  function homeAway(home, away, games) {
    let neutral = games - home - away;
    return `${home} home · ${away} away${neutral ? ` · ${neutral} neutral` : ""}`;
  }
  function checklistPage() {
    let owned = new Set(CHECKLIST.owned),
      have = (m) => owned.has(m.id),
      digital = (m) => !have(m) && (CHECKLIST.digital || []).includes(m.id),
      none = (m) => !have(m) && (CHECKLIST.none || []).includes(m.id),
      kinds = {
        all: ["All games", seniorAsc],
        missing: ["Missing", seniorAsc.filter((m) => !have(m) && !digital(m) && !none(m))],
        have: ["Have", seniorAsc.filter(have)],
        digital: ["Digital only", seniorAsc.filter(digital)],
        none: ["No official programme", seniorAsc.filter(none)],
      },
      list = kinds[checkShow][1],
      row = (m) =>
        `<li class="${have(m) ? "have" : digital(m) || none(m) ? "digi" : "miss"}"><a href="#${m.id}"><b>${E(m.opponent)}</b><span>${E(nice(m.iso))}, ${place(m)}, ${E(compLabel(m))}</span></a><em>${have(m) ? "✓ Have" : digital(m) ? "Digital only" : none(m) ? "No official programme" : "Missing"}</em></li>`,
      total = [...group(seniorAsc, (m) => m.season)].reduce((o, [s, l]) => ((o[s] = l), o), {});
    tab("collection");
    $("collection").innerHTML =
      collectionNav("checklist") +
      `<p class="chk-sum"><b>${owned.size}</b> programmes I have, <b>${kinds.missing[1].length}</b> missing, <b>${kinds.digital[1].length}</b> digital only and <b>${kinds.none[1].length}</b> with no official programme, out of ${plural(seniorAsc.length, "Coventry game")}.${CHECKLIST.updated ? ` Updated ${E(nice(CHECKLIST.updated))}.` : ""}</p>` +
      `<div class="col-nav" role="group" aria-label="Which programmes to show">${Object.entries(kinds)
        .map(([v, [label, l]]) => `<button class="btn${v === checkShow ? " on" : ""}" data-chk="${v}" aria-pressed="${v === checkShow}">${label} (${l.length})</button>`)
        .join("")}</div>` +
      (list.length
        ? [...group(list, (m) => m.season)]
            .map(([s, l]) => `<h3 class="sec">${E(s)} <small>${total[s].filter(have).length} of ${total[s].length}</small></h3><ul class="chk">${l.map(row).join("")}</ul>`)
            .join("")
        : `<p>${checkShow === "missing" ? "None missing." : checkShow === "digital" ? "None digital only." : checkShow === "none" ? "None without an official programme." : "None ticked yet."}</p>`);
    $("collection")
      .querySelectorAll("[data-chk]")
      .forEach(
        (b) =>
          (b.onclick = () => {
            checkShow = b.dataset.chk;
            checklistPage();
            $("collection").querySelector(`[data-chk="${checkShow}"]`).focus();
          }),
      );
  }
  // Every game I have been to, with or without my own photos. Read straight from data/photos.json,
  // so it updates itself whenever photos are added.
  function hasPhotos(m) {
    return !!MPHOTOS[m.id]?.length;
  }
  let photoShow = "all";
  function photoChecklistPage() {
    let games = [...ALLM].sort(byDate),
      kinds = {
        all: ["All games", games],
        with: ["With photos", games.filter(hasPhotos)],
        without: ["No photos", games.filter((m) => !hasPhotos(m))],
      },
      row = (m) =>
        `<li class="${hasPhotos(m) ? "have" : "miss"}"><a href="#${m.id}"><b>${E(m.cov ? m.opponent : `${m.home} v ${m.away}`)}</b><span>${E(nice(m.iso))}, ${m.cov ? place(m) + ", " : ""}${E(compLabel(m))}</span></a><em>${hasPhotos(m) ? `📷 ${plural(MPHOTOS[m.id].length, "photo")}` : "No photos"}</em></li>`,
      part = (title, all) => {
        let list = all.filter((m) => kinds[photoShow][1].includes(m)),
          seasons = group(all, (m) => m.season);
        return list.length
          ? `<h3 class="sec">${title} <small>${all.filter(hasPhotos).length} of ${all.length} with photos</small></h3>` +
              [...group(list, (m) => m.season)]
                .map(([s, l]) => {
                  let total = seasons.get(s);
                  return `<h4 class="col-season">${E(s)} <small>${total.filter(hasPhotos).length} of ${total.length}</small></h4><ul class="chk">${l.map(row).join("")}</ul>`;
                })
                .join("")
          : "";
      };
    tab("collection");
    $("collection").innerHTML =
      collectionNav("photocheck") +
      `<p class="chk-sum"><b>${kinds.with[1].length}</b> games have my photos and <b>${kinds.without[1].length}</b> don't, out of ${plural(games.length, "game")}.</p>` +
      `<div class="col-nav" role="group" aria-label="Which games to show">${Object.entries(kinds)
        .map(([v, [label, l]]) => `<button class="btn${v === photoShow ? " on" : ""}" data-phc="${v}" aria-pressed="${v === photoShow}">${label} (${l.length})</button>`)
        .join("")}</div>` +
      (part("Coventry games", games.filter((m) => m.category !== "Other")) + part("Non-Coventry games", games.filter((m) => m.category === "Other")) || "<p>None.</p>");
    $("collection")
      .querySelectorAll("[data-phc]")
      .forEach(
        (b) =>
          (b.onclick = () => {
            photoShow = b.dataset.phc;
            photoChecklistPage();
            $("collection").querySelector(`[data-phc="${photoShow}"]`).focus();
          }),
      );
  }
  function collectionPage(k) {
    if (k === "checklist") return checklistPage();
    if (k === "photocheck") return photoChecklistPage();
    let c = COLLECTION[k],
      pics = c.pics(),
      ms = collectionGames(k),
      bySeason = [...group(ms, (m) => m.season)],
      show = colSeason === "by" || bySeason.some(([s]) => s === colSeason) ? colSeason : "",
      who = (m) => (m.cov ? m.opponent : `${m.home} v ${m.away}`),
      tile = (m) =>
        collectionPics(k, m)
          .map(
            (p) =>
              `<a href="#${m.id}"><b>${E([m, ...(p.also || []).map((id) => MID[id])].map(who).join(" and "))}<span>${E(nice(m.iso))}</span></b><img src="${EA(p.src)}" width="${+p.w}" height="${+p.h}" alt="${EA(`${c.one}: ${m.home} v ${m.away}`)}" loading="lazy"></a>`,
          )
          .join(""),
      photos = (m) => (
        (LB.groups["col:" + m.id] = pics[m.id].map((p) => ({ ...p, match: m.id }))),
        `<div class="col-game"><a href="#${m.id}"><b>${E(who(m))}${m.cov ? ` (${place(m)})` : ""}, ${E(nice(m.iso))}</b></a>${photoGrid(LB.groups["col:" + m.id], "col:" + m.id)}</div>`
      ),
      grid = (list) => (k === "photos" ? list.map(photos).join("") : `<div class="col-grid ${k}">${list.map(tile).join("")}</div>`),
      pictures = (list) => list.reduce((n, m) => n + collectionPics(k, m).length, 0),
      isCov = (m) => m.category !== "Other" && !collectionPics(k, m).some((p) => p.nonCoventry),
      shown = show && show !== "by" ? ms.filter((m) => m.season === show) : ms,
      parts = [
        ["Coventry games", shown.filter(isCov)],
        ["Non-Coventry games", shown.filter((m) => !isCov(m))],
      ].filter(([, list]) => list.length),
      opt = (v, label) => `<option value="${EA(v)}"${v === show ? " selected" : ""}>${E(label)}</option>`;
    tab("collection");
    $("collection").innerHTML =
      collectionNav(k) +
      (k === "seasons" && collectionCount(k)
        ? [...pics]
            .reverse()
            .map(
              (c, i) =>
                `<h3 class="sec">${c.name ? E(c.name) + ", " : ""}${c.seasons.map((s) => `<a class="link" href="#seasons/${encodeURIComponent(s)}">${E(s)}</a>`).join(", ")}</h3>${keepRow(c.pictures, "seasoncard:" + i, "col-grid tickets")}`,
            )
            .join("")
        : ms.length
        ? `<label class="col-pick">Show <select id="colSeason">${opt("", "All together")}${opt("by", "All, by season")}${bySeason.map(([s]) => opt(s, s + " only")).join("")}</select></label>` +
          (parts.length > 1 ? `<button class="btn col-jump" id="colJump">Go to ${parts[1][0].replace("games", "games ↓")}</button>` : "") +
          parts
            .map(
              ([title, list], i) =>
                `<h3 class="sec" id="colPart${i}">${title} (${plural(pictures(list), "picture")})</h3>` +
                (show === "by" ? [...group(list, (m) => m.season)].map(([s, l]) => `<h4 class="col-season">${E(s)}</h4>${grid(l)}`).join("") : grid(list)),
            )
            .join("")
        : "<p>None added yet.</p>");
    if ($("colJump")) $("colJump").onclick = () => $("colPart1").scrollIntoView({ behavior: "smooth" });
    if (ms.length)
      $("colSeason").onchange = (e) => {
        colSeason = e.target.value;
        collectionPage(k);
        $("colSeason").focus();
      };
  }
  function yearView(y) {
    let ms = yearGames(y),
      rest = ALLM.filter((m) => m.iso.startsWith(y) && m.category !== "Coventry City game"),
      soFar = yearSoFar(y),
      last = String(y - 1),
      lastMs = yearGames(last),
      pills = `<div class="spills">${YEARS.map((k) => {
        let t = tally(yearGames(k));
        return `<button data-year="${k}" class="${k === y ? "on" : ""}" title="${t.g ? `${plural(t.g, "Coventry game")} · W${t.w} D${t.d} L${t.l}` : "No Coventry first-team games"}">${k}<span class="mini"><i class="W" style="flex:${t.w}"></i><i class="D" style="flex:${t.d}"></i><i class="L" style="flex:${t.l}"></i></span></button>`;
      }).join("")}</div>`,
      span = [...ms, ...rest].sort(byDate),
      hero = `<div class="pp-hero cov"><span class="av gp-ico">🎉</span><div class="pp-id"><h2>My ${y} in football${soFar ? " so far" : ""}</h2><div class="sub">${span.length > 1 ? `First game ${E(nice(span[0].iso))} · ${soFar ? "latest" : "last"} game ${E(nice(span.at(-1).iso))}` : E(nice(span[0].iso))}</div><div class="sub">The figures count Coventry first-team games only, friendlies included.${rest.length ? ` I also went to ${plural(rest.length, "other game")}, listed further down.` : ""}</div></div></div>`;
    $("year").innerHTML =
      `<h2>My Years</h2>` +
      pills +
      hero +
      (ms.length ? yearReview(y, ms, last, lastMs) : `<p>No Coventry first-team games in ${y}.</p>`) +
      yearOthers(rest) +
      (ms.length ? `<h3 class="sec">Every Coventry game in ${y} (${ms.length})</h3>${[...ms].reverse().map(seasonCard).join("")}` : "") +
      chart(
        "Coventry games, year by year",
        YEARS.filter((k) => yearGames(k).length).map((k) => wdlRow(k, tally(yearGames(k)))),
        { legend: wdlLegend() },
      );
    decorate($("year"));
  }
  function yearReview(y, ms, last, lastMs) {
    let t = tally(ms),
      homeN = ms.filter((m) => place(m) === "home").length,
      awayN = ms.filter((m) => place(m) === "away").length,
      newG = Object.values(FIRST_AT).filter((m) => m.iso.startsWith(y)).sort(byDate),
      lastNew = Object.values(FIRST_AT).filter((m) => m.iso.startsWith(last)).length,
      vs = (v) => (lastMs.length ? ` · ${v} in ${last}` : ""),
      att = ms.filter((m) => +m.attendance),
      avg = att.length ? Math.round(att.reduce((a, m) => a + +m.attendance, 0) / att.length) : 0,
      crowd = best(att, (m) => +m.attendance),
      trip = best(ms, (m) => +m.miles, (m) => +m.miles > 0),
      most = best(ms, (m) => +m.hs + +m.as),
      level = ms.filter((m) => m !== most && +m.hs + +m.as === +most.hs + +most.as),
      // same order as Records › Matches: margin, then goals. Games level on margin are mentioned too.
      wins = ms.filter((m) => m.wdl === "W").sort((a, b) => covMargin(b) - covMargin(a) || +b.cg - +a.cg),
      losses = ms.filter((m) => m.wdl === "L").sort((a, b) => covMargin(a) - covMargin(b) || +b.og - +a.og),
      also = (list) => {
        let same = list.slice(1).filter((m) => covMargin(m) === covMargin(list[0]));
        if (!same.length) return "";
        return `<br>Same margin: ${same.length > 2 ? `${same.length} other games` : same.map((m) => mlink(m)).join(", ")}`;
      },
      run = streak(ms, (m) => m.wdl !== "L"),
      goals = {},
      seen = {},
      ids = new Set(ms.map((m) => m.id)),
      on = (x) => ids.has(x.id) && !/unused|unconfirmed|unverified/i.test(x.role),
      nPlayers = 0;
    ms.forEach((m) =>
      (m.events || [])
        .filter((e) => e.icon === "⚽" && e.team === "Coventry City" && !e.og && e.player && !/not (yet )?identified|unknown/i.test(e.player))
        .forEach((e) => (goals[e.player] = (goals[e.player] || 0) + 1)),
    );
    DB.players.forEach((p) => {
      let n = p.cov.filter(on).length;
      if (n) seen[p.name] = n;
      if (n || p.opp.some(on)) nPlayers++;
    });
    let ranked = (o) => Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
      scorers = ranked(goals),
      watched = ranked(seen),
      leaders = (list) => {
        let l = list.filter((x) => x[1] === list[0][1]);
        return l.length > 3 ? `${l.length} players level` : l.map((x) => plink(x[0])).join(", ");
      },
      months = group(ms, (m) => +m.iso.slice(5, 7) - 1),
      photos = ms.flatMap((m) =>
        (MPHOTOS[m.id] || []).map((p) => ({ ...p, label: `${nice(m.iso)} · ${line(m)}`, match: m.id })),
      );
    LB.groups["y:" + y] = photos;
    return (
      statCards([
        [t.g, "Coventry games", "⚽", homeAway(homeN, awayN, t.g) + vs(lastMs.length)],
        [`W${t.w} D${t.d} L${t.l}`, "Record", "📊", `${pct(t.w, t.g)} won${vs(pct(tally(lastMs).w, lastMs.length))}`],
        [`${t.gf}–${t.ga}`, "Goals for and against", "🥅", `${plural(t.gf + t.ga, "goal")} seen${vs(tally(lastMs).gf + tally(lastMs).ga)}`],
        [newG.length, "New grounds", "🏟️", `first time with Coventry${vs(lastNew)}`],
        [Math.round(yearMiles(ms)).toLocaleString(), "Miles travelled", "🚗", `round trips${vs(Math.round(yearMiles(lastMs)).toLocaleString())}`],
      ]) +
      `<div class="form-wrap"><b>Results</b><div class="form">${ms
        .map((m) => `<a class="fchip ${m.wdl}" href="#${m.id}" title="${EA(m.date)} · ${EA(line(m))}">${m.wdl}</a>`)
        .join("")}</div><span class="sub">oldest → newest</span></div>` +
      cards([
        ["Best win", wins.length ? mlink(wins[0]) : null, wins.length ? when(wins[0]) + also(wins) : ""],
        ["Worst defeat", losses.length ? mlink(losses[0]) : null, losses.length ? when(losses[0]) + also(losses) : ""],
        ["Top scorer seen", scorers.length ? leaders(scorers) : null, scorers.length ? `${plural(scorers[0][1], "goal")} for Coventry` : ""],
        ["Biggest crowd", crowd && mlink(crowd, num(crowd.attendance)), crowd ? `${E(line(crowd))} · ${gLink(crowd.stadium)}<br>Average ${num(avg)}${att.length < ms.length ? ` (${plural(ms.length - att.length, "game")} with no crowd figure left out)` : ""}` : ""],
        ["Longest trip", trip && mlink(trip, `${num(trip.miles)} miles`), trip ? `${E(line(trip))} · ${gLink(trip.stadium)}` : ""],
        ["Highest-scoring game", +most.hs + +most.as ? mlink(most) : null, `${plural(+most.hs + +most.as, "goal")} · ${when(most)}${level.length ? `<br>Same total: ${level.length > 2 ? `${level.length} other games` : level.map((m) => mlink(m)).join(", ")}` : ""}`],
        ["Longest unbeaten run", run.n > 1 ? plural(run.n, "game") : null, run.n > 1 ? `Of the games I saw · ${mlink(run.a, run.a.date)} to ${mlink(run.b, run.b.date)}` : ""],
        ["Coventry player watched most", watched.length ? leaders(watched) : null, watched.length ? plural(watched[0][1], "appearance") : ""],
        ["Players seen", nPlayers ? nPlayers.toLocaleString() : null, "Both teams, unused subs not counted"],
      ]) +
      `<div class="chart-grid yr-grid">${chart(
        "Month by month",
        Object.keys(MONTHS)
          .map((n, i) => [n, tally(months.get(i) || [])])
          .filter(([, x], i) => x.g || !yearSoFar(y) || i <= new Date().getMonth())
          .map(([n, x]) => (x.g ? wdlRow(n, x) : { label: n, parts: [], value: "–" })),
        { legend: wdlLegend() },
      )}${
        scorers.length
          ? chart(
              "Coventry scorers seen",
              scorers.slice(0, 12).map(([n, v]) => ({ html: plink(n), parts: [["B", v]], value: plural(v, "goal") })),
            )
          : ""
      }</div>` +
      (newG.length
        ? `<h3 class="sec">New grounds (${newG.length})</h3><div class="yr-gs">${newG
            .map((m) => {
              let ph = GPHOTOS[m.stadium];
              return `<div class="yr-g">${ph ? `<img src="${EA(ph.src)}" alt="" loading="lazy" onerror="this.remove()">` : ""}<div><b>${gLink(m.stadium)}</b><span class="sub">${E(nice(m.iso))} · ${mlink(m)}</span>${ph ? `<span class="yr-cr">${ph.own ? "My photo" : `Photo: ${E(ph.author || "Wikimedia Commons")}${ph.licence ? " · " + E(ph.licence) : ""}`}</span>` : ""}</div></div>`;
            })
            .join("")}</div>`
        : "") +
      (photos.length ? `<h3 class="sec">📷 My photos (${photos.length})</h3>${photoGrid(photos, "y:" + y, 21)}` : "")
    );
  }
  function yearOthers(rest) {
    if (!rest.length) return "";
    let miles = yearMiles(rest);
    return `<h3 class="sec">Other games I went to (${rest.length})</h3><p class="meta">Youth games and games without Coventry's first team. Not counted in the figures above${miles ? `, and neither are the ${Math.round(miles).toLocaleString()} miles to get to them` : ""}.</p><div class="pm-list">${[...rest]
      .reverse()
      .map(
        (m) =>
          `<a class="pm-row" href="#${m.id}"><span class="pm-date">${E(nice(m.iso))}${pcam(m)}<span class="sub">${E(compLabel(m))}</span></span><span class="pm-t mh">${E(m.home)}${crest(m.home)}</span><span class="pm-score">${m.hs}–${m.as}</span><span class="pm-t">${crest(m.away)}${E(m.away)}</span><span class="pm-role"><span class="sub">${E(m.stadium)}</span></span></a>`,
      )
      .join("")}</div>`;
  }
  onFirstOpen("year", () => yearView(YEARS[0]));
  $("year").onclick = (e) => {
    let b = e.target.closest("[data-year]");
    if (b) go({ v: "year", s: b.dataset.year });
  };
  // ---- Milestone Games tab: a countdown to the next 50th game (400th, 450th, ...), above a look back at the
  // first game and every 50th since. For the first ten games after a milestone, that game gets a banner too.
  // Counts every game attended (chrono), so it carries on by itself: nothing here is typed by hand.
  function gameNo(n) {
    return n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
  }
  // "17 years 2 months", "10 months" or "24 days" between two dates
  function howLong(a, b) {
    let [y1, m1, d1] = a.split("-").map(Number),
      [y2, m2, d2] = b.split("-").map(Number),
      mon = (y2 - y1) * 12 + m2 - m1 - (d2 < d1 ? 1 : 0);
    if (!mon) return plural(Math.round((Date.parse(b) - Date.parse(a)) / 864e5), "day");
    return [Math.floor(mon / 12) && plural(Math.floor(mon / 12), "year"), mon % 12 && plural(mon % 12, "month")].filter(Boolean).join(" ");
  }
  // My ticket and programme for a game; league home games without a ticket show that season's season ticket
  function bigKeeps(m) {
    let t = [TICKETS[m.id] || []].flat(),
      league = /^(Premier League|Championship|League One|League Two)$/.test(compName(m));
    if (!t.length && m.category === "Coventry City game" && league && place(m) === "home") {
      let card = SEASONTIX.find((c) => c.seasons.includes(m.season));
      if (card) t = card.pictures.slice(0, 1);
    }
    return [...t, ...[PROGRAMMES[m.id] || []].flat()];
  }
  // One milestone game: result, scorers, then my own pictures (a ground photo only if I have none)
  function bigStop(n, m) {
    let photos = MPHOTOS[m.id] || [],
      keeps = bigKeeps(m),
      ph = GPHOTOS[m.stadium],
      group = "big:" + m.id;
    LB.groups[group] = photos.map((p) => ({ ...p, label: `${nice(m.iso)} · ${line(m)}`, match: m.id }));
    return `<article class="bg-stop ${m.cov ? m.wdl : ""}"><div class="bg-no"><b>${n === 1 ? "1st" : gameNo(n)}</b><span>game</span></div><div class="bg-body"><div class="sub">${E(nice(m.iso))} · ${compLink(m)}${m.round ? " · " + E(m.round) : ""}</div><a class="bg-score" href="#${m.id}"><span>${crest(m.home)}${E(m.home)}</span><b>${m.hs}–${m.as}</b><span>${crest(m.away)}${E(m.away)}</span></a>${m.shootout ? `<div class="bg-pens">${E(m.shootout)}</div>` : ""}${scorersLine(m).replace("<span>&nbsp;</span>", "")}${
      keeps.length ? keepRow(keeps, "bigkeep:" + m.id) + (/season-/.test(keeps[0].src) ? `<div class="sub bg-cap">${E(keeps[0].caption.replace(/, front$/, ""))}${keeps.length > 1 ? " and programme" : ""}</div>` : "") : ""
    }${photos.length ? photoGrid(LB.groups[group].slice(0, 6).map((p) => ({ ...p, label: "" })), group) + (photos.length > 6 ? `<a class="bg-more" href="#${m.id}">See all ${photos.length} photos on the match page</a>` : "") : ""}${
      !keeps.length && !photos.length && ph
        ? `<figure class="bg-ground"><img src="${EA(ph.src)}" alt="${EA(m.stadium)}" loading="lazy"><figcaption class="sub">${E(m.stadium)} · ${ph.own ? "My photo" : `Photo: ${E(ph.author || "Wikimedia Commons")}${ph.licence ? " · " + E(ph.licence) : ""}`}</figcaption></figure>`
        : ""
    }</div></article>`;
  }
  // What happened between two milestones: from = the milestone before, to = the last game counted
  function bigChapter(from, to) {
    let ms = chrono.slice(from === 1 ? 0 : from, to),
      cov = ms.filter((m) => m.category === "Coventry City game"),
      t = tally(cov),
      before = new Set(chrono.slice(0, from === 1 ? 0 : from).map((m) => m.stadium)),
      fresh = new Set(ms.map((m) => m.stadium).filter((x) => !before.has(x))).size,
      win = best(cov, covMargin, (m) => m.wdl === "W"),
      others = ms.length - cov.length;
    return `<div class="bg-chap"><b>Games ${from === 1 ? 1 : from + 1} to ${to}</b><span>⏱️ ${howLong(chrono[from - 1].iso, chrono[to - 1].iso)}</span><span>📊 Coventry W${t.w} D${t.d} L${t.l}</span>${others ? `<span>⚽ ${plural(others, "other game")}</span>` : ""}<span>🏟️ ${plural(fresh, "new ground")}</span>${win ? `<span>⭐ Best win: ${mlink(win)}</span>` : ""}</div>`;
  }
  function bigGameView() {
    let n = chrono.length,
      done = Math.floor(n / 50) * 50,
      goal = done + 50,
      left = goal - n,
      m = done && n - done < 10 ? chrono[done - 1] : null,
      // a few days' grace, so a game played but not added yet still counts towards the next milestone
      since = new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10),
      from = [since, chrono.at(-1).iso].sort().at(-1),
      road = fixturesFrom(from).slice(0, Math.min(left, 6)),
      last = road.length === left ? road.at(-1) : null,
      stops = [1, ...Array.from({ length: done / 50 }, (_, i) => (i + 1) * 50)],
      now = n > stops.at(-1),
      cov = chrono.filter((x) => x.category === "Coventry City game").length;
    $("milestones").innerHTML =
      `<h2>Milestone Games</h2>` +
      (m
        ? `<div class="pp-hero cov bg-hero"><div class="bg-big">${done}</div><div class="pp-id"><h2>My ${gameNo(done)} game</h2><div class="bg-line">${mlink(m)}</div><div class="sub">${E(nice(m.iso))} · ${gLink(m.stadium)}</div><div class="sub">${howLong(chrono[0].iso, m.iso)} after my first game</div></div></div>`
        : "") +
      `<div class="pp-hero cov bg-hero"><div class="bg-big">${n}</div><div class="pp-id"><h2>${plural(left, "game")} to go to my ${gameNo(goal)}</h2>${last ? `<div class="bg-line">If I go to every game below, it will be ${E(last.home || "a game")} v ${E(last.away || "opponent to be confirmed")}</div><div class="sub">${E(nice(last.date))}${last.ko ? " · " + E(last.ko) : ""} · ${E(last.competition || "")}</div>` : ""}<div class="pg-bar"><div style="width:${2 * (n - done)}%"></div></div></div></div>` +
      (road.length
        ? `<h3 class="sec">The road to ${goal}</h3><div class="bg-road">${road
            .map(
              (f, i) =>
                `<div class="bg-next${n + i + 1 === goal ? " goal" : ""}"><b class="bg-rn">${n + i + 1}</b><span class="bg-rc">${crest(f.home)}${crest(f.away)}</span><b>${E(f.home || "To be confirmed")} v ${E(f.away || "to be confirmed")}</b><span class="sub">${E(nice(f.date))}${f.ko ? " · " + E(f.ko) : ""}<br>${E(f.competition || "")}</span></div>`,
            )
            .join("")}</div><p class="sub">Missing one, or adding another game, changes these numbers.</p>`
        : "") +
      `<h3 class="sec">My ${n} games so far</h3>` +
      statCards([
        [chrono.reduce((a, x) => a + +x.hs + +x.as, 0).toLocaleString(), "Goals seen", "⚽", "by both teams, shootouts not counted"],
        [new Set(chrono.map((x) => x.stadium)).size, "Grounds", "🏟️", plural(new Set(chrono.flatMap((x) => [x.home, x.away])).size, "team")],
        [new Set(chrono.map(country)).size, "Countries", "🌍", "where I've watched a game"],
        [cov, "Coventry games", "🩵", "first team, friendlies included"],
        [n - cov, "Other games", "👀", "youth games included"],
      ]) +
      `<h3 class="sec">Every 50th game</h3><p class="sub">All games count here, not just Coventry's. Click a score to open the match page, or a picture to enlarge it.</p><div class="bg-tl">${stops
        .map((k, i) => (i ? bigChapter(stops[i - 1], k) : "") + bigStop(k, chrono[k - 1]))
        .join("")}${now ? bigChapter(stops.at(-1), n) : ""}<article class="bg-stop todo"><div class="bg-no"><b>${gameNo(goal)}</b><span>game</span></div><div class="bg-body"><b>Still to come</b><div class="sub">The result, scorers, photos, ticket and programme will appear here.</div></div></article></div>` +
      chart(
        "How long each 50 took",
        stops.slice(1).concat(now ? [n] : []).map((k, i) => {
          let a = chrono[stops[i] - 1].iso,
            b = chrono[k - 1].iso;
          return { label: `${stops[i] === 1 ? 1 : stops[i] + 1}–${k}`, parts: [["B", Math.round((Date.parse(b) - Date.parse(a)) / 864e5)]], value: howLong(a, b) + (k % 50 ? " so far" : "") };
        }),
      );
  }
  onFirstOpen("milestones", bigGameView);
  // ---- Promotion Season: 2025/26 told as a story. The words and the choice of photos are in
  // data/promotion-season.json; every score, date and total is worked out from the match data.
  function storyPhoto(p) {
    let m = MID[p.m],
      x = (MPHOTOS[p.m] || []).find((y) => y.src.split("/").pop().split(".")[0] === p.n);
    return m && x ? { ...x, caption: p.c, label: "", match: p.m } : null;
  }
  // League place after each round: one square per game, linked to its match page
  function storyPlaces(ms) {
    let by = {};
    ms.filter((m) => m.competition === "Championship").forEach((m) => (by[+String(m.round).replace(/\D/g, "")] = m));
    let word = { W: "won", D: "drew", L: "lost" };
    return `<h3 class="sec">Where Coventry stood after each league game</h3><div class="st-places">${STORY.positions
      .map((pos, i) => {
        let m = by[i + 1],
          x = m || STORY.missed[i + 1];
        if (!x) return "";
        let tip = `Game ${i + 1}, ${nice(m ? m.iso : x.date)}: ${line(x)}. ${word[x.wdl]}, ${nth(pos)}${m ? "" : ". I wasn't at this one"}`,
          inner = `<b>${pos}</b><span>${x.wdl}</span>`;
        return m ? `<a class="${x.wdl}" href="#${m.id}" title="${EA(tip)}" aria-label="${EA(tip)}">${inner}</a>` : `<i class="${x.wdl} away" role="img" title="${EA(tip)}" aria-label="${EA(tip)}">${inner}</i>`;
      })
      .join("")}</div><p class="sub">The big number is the league place, the letter is the result. The first square is the opening day, and each one opens the match page. The two with dashed edges are the league games I missed: ${Object.values(STORY.missed)
      .map((x) => E(line(x)))
      .join(" and ")}.</p>`;
  }
  function storyGame(m) {
    let n = (MPHOTOS[m.id] || []).length,
      home = m.home === "Coventry City";
    return `<a class="st-game ${m.wdl}" href="#${m.id}">${crest(m.opponent)}<span><b>${E(m.opponent)}</b><small>${E(nice(m.iso))}, ${home ? "home" : "away"}${m.competition === "Championship" ? "" : ", " + E(compLabel(m))}${n ? ` · 📷 ${n}` : ""}</small></span><b class="st-sc" title="Coventry's score first">${m.cg}–${m.og}</b></a>`;
  }
  function storyView() {
    let box = $("promotion");
    if (!STORY) return void (box.innerHTML = "<h2>Promotion Season</h2><p>The story could not be loaded.</p>");
    let ms = senior.filter((m) => m.season === STORY.season).sort(byDate),
      t = tally(ms),
      f = FINISHES[STORY.season],
      lg = ms.filter((m) => m.competition === "Championship").length,
      sum = (k) => ms.reduce((a, m) => a + (+m[k] || 0), 0),
      photos = ms.reduce((a, m) => a + (MPHOTOS[m.id] || []).length, 0),
      cover = storyPhoto(STORY.cover),
      from = "",
      sc = {};
    ms.forEach((m) => m.events.forEach((e) => e.icon === "⚽" && e.team === "Coventry City" && !e.og && (sc[e.player] = (sc[e.player] || 0) + 1)));
    let top = Object.entries(sc).sort((a, b) => b[1] - a[1]).slice(0, 5);
    if (cover) LB.groups["story:cover"] = [cover];
    let chapters = STORY.chapters.map((c, i) => {
      let games = ms.filter((m) => m.iso > from && m.iso <= c.to),
        pics = [c.lead, ...c.pics].map(storyPhoto).filter(Boolean),
        g = "story:" + i,
        ct = tally(games);
      from = c.to;
      LB.groups[g] = pics;
      return `<article class="st-ch${c.big ? " st-big" : ""}"><div class="st-top">${pics[0] ? `<figure class="st-lead"><button data-lb="${g}" data-i="0" title="Click to enlarge"><img src="${EA(pics[0].src)}" alt="${EA(pics[0].caption)}" loading="lazy"></button><figcaption>${E(pics[0].caption)}</figcaption></figure>` : ""}<div class="st-text"><div class="st-no">${c.big ? E(c.big) : `Chapter ${i + 1}`}</div><h3>${E(c.title)}</h3>${c.text.map((x) => `<p>${E(x).replace(/(\d)–(\d)/g, "$1\u2060–\u2060$2")}</p>`).join("")}${c.memory ? `<blockquote>${E(c.memory)}</blockquote>` : ""}${games.length > 1 ? `<div class="st-rec">${plural(games.length, "game")}: W${ct.w} D${ct.d} L${ct.l}</div>` : ""}</div></div>${
        pics.length > 1
          ? `<div class="st-pics">${pics
              .slice(1)
              .map((p, k) => `<figure><button data-lb="${g}" data-i="${k + 1}" title="Click to enlarge"><img src="${EA(p.thumb || p.src)}" alt="${EA(p.caption)}" loading="lazy"></button><figcaption>${E(p.caption)}</figcaption></figure>`)
              .join("")}</div>`
          : ""
      }<div class="st-games">${games.map(storyGame).join("")}</div></article>`;
    });
    box.innerHTML =
      `<div class="st-cover">${cover ? `<button data-lb="story:cover" data-i="0" title="${EA(cover.caption)}: click to enlarge"><img src="${EA(cover.src)}" alt="${EA(cover.caption)}"></button>` : ""}<div><span>Coventry City ${E(STORY.season.replace("/", "–"))}</span><h2>${E(STORY.title)}</h2></div></div>` +
      STORY.intro.map((x) => `<p class="st-intro">${E(x)}</p>`).join("") +
      statCards([
        [nth(f.pos), "Champions", "🏆", `${f.pts} points from ${f.p} games`],
        [`${lg} of ${f.p}`, "League games I was at", "🎟️", `${ms.length} Coventry games with cups and friendlies`],
        [`W${t.w} D${t.d} L${t.l}`, "What I saw", "📊", "all those games"],
        [sum("cg"), "Coventry goals I saw", "⚽", top.length ? `${E(top[0][0])} got ${top[0][1]}` : ""],
        [sum("miles").toLocaleString(), "Miles", "🚗", `to ${plural(new Set(ms.map((m) => m.stadium)).size, "ground")}`],
      ]) +
      storyPlaces(ms) +
      chapters.join("") +
      `<h3 class="sec">Who scored the goals I saw</h3><div class="st-top5">${top.map(([p, n]) => `<div><b>${n}</b>${pLink({ name: p, kind: "cov" })}</div>`).join("")}</div>` +
      `<p class="st-end">I took ${photos} photos at these games, and they are all on the match pages. <a href="#seasons/${encodeURIComponent(STORY.season)}">See every game and figure from ${E(STORY.season.replace("/", "–"))}</a></p>`;
    decorate(box);
  }
  onFirstOpen("promotion", storyView);
  // ---- My Coventry XI: pick a best team from the Coventry players I've seen.
  // The team saved in data/my-xi.json is what everyone sees first; changes made on the page stay in that browser.
  // Each formation runs from the goalkeeper up the pitch, left to right as the team attacks.
  const XI_SHAPES = {
    "4-2-3-1": [["Goalkeeper"], ["Left back", "Centre back", "Centre back", "Right back"], ["Midfielder", "Midfielder"], ["Left wing", "Attacking midfielder", "Right wing"], ["Striker"]],
    "4-4-2": [["Goalkeeper"], ["Left back", "Centre back", "Centre back", "Right back"], ["Left midfielder", "Midfielder", "Midfielder", "Right midfielder"], ["Striker", "Striker"]],
    "4-3-3": [["Goalkeeper"], ["Left back", "Centre back", "Centre back", "Right back"], ["Midfielder", "Midfielder", "Midfielder"], ["Left wing", "Striker", "Right wing"]],
    "3-4-2-1": [["Goalkeeper"], ["Centre back", "Centre back", "Centre back"], ["Left wing-back", "Midfielder", "Midfielder", "Right wing-back"], ["Attacking midfielder", "Attacking midfielder"], ["Striker"]],
    "3-4-1-2": [["Goalkeeper"], ["Centre back", "Centre back", "Centre back"], ["Left wing-back", "Midfielder", "Midfielder", "Right wing-back"], ["Attacking midfielder"], ["Striker", "Striker"]],
    "3-5-2": [["Goalkeeper"], ["Centre back", "Centre back", "Centre back"], ["Left wing-back", "Midfielder", "Midfielder", "Midfielder", "Right wing-back"], ["Striker", "Striker"]],
  };
  // The positions that suit each job, then the general ones that might
  const XI_FITS = {
    Goalkeeper: ["GK", ""],
    "Left back": ["LB FB", "DF"],
    "Right back": ["RB FB", "DF"],
    "Centre back": ["CB", "DF"],
    "Left wing-back": ["LB FB LM", "DF"],
    "Right wing-back": ["RB FB RM", "DF"],
    Midfielder: ["CM DM", "MF"],
    "Attacking midfielder": ["AM", "MF"],
    "Left midfielder": ["LM LW WG", "MF"],
    "Right midfielder": ["RM RW WG", "MF"],
    "Left wing": ["LW LM WG", "FW MF"],
    "Right wing": ["RW RM WG", "FW MF"],
    Striker: ["ST", "FW"],
  };
  // 0 = plays there, 1 = might (only a general position is known), 2 = plays somewhere else
  function xiFit(name, job) {
    let codes = posCodes(name),
      i = XI_FITS[job].findIndex((x) => codes.some((c) => x.split(" ").includes(c)));
    return i < 0 ? 2 : i;
  }
  const XI_KEY = "my-coventry-xi";
  // First-team games only, friendlies included; time on the bench doesn't count
  function xiPlayers() {
    let on = (x) => !/unused|unconfirmed|unverified/i.test(x.role),
      first = new Set(senior.map((m) => m.id));
    return DB.players
      .map((p) => {
        let apps = p.cov.filter((x) => on(x) && first.has(x.id)).sort((a, b) => MID[a.id].iso.localeCompare(MID[b.id].iso));
        return {
          name: p.name,
          keeper: KEEPERS.has(p.name),
          ids: apps.map((x) => x.id),
          games: apps.length,
          starts: apps.filter((x) => x.role === "Starter").length,
          goals: p.goals.filter((g) => first.has(g.id) && isCov(g.team)).length,
          from: apps.length ? MID[apps[0].id].iso.slice(0, 4) : "",
          to: apps.length ? MID[apps.at(-1).id].iso.slice(0, 4) : "",
        };
      })
      .filter((p) => p.games)
      .sort((a, b) => b.games - a.games || b.goals - a.goals || a.name.localeCompare(b.name));
  }
  // A saved team, with anything that no longer fits (an unknown player, a name twice, a keeper outfield) left out
  function xiTeam(t, by) {
    let xi = Array(11).fill(null);
    (Array.isArray(t?.players) ? t.players : []).slice(0, 11).forEach((n, i) => {
      if (by[n] && by[n].keeper === (i === 0) && !xi.includes(n)) xi[i] = n;
    });
    return { shape: Object.hasOwn(XI_SHAPES, t?.formation) ? t.formation : "4-2-3-1", xi };
  }
  onFirstOpen("myxi", () => {
    let box = $("myxi"),
      list = xiPlayers(),
      by = Object.fromEntries(list.map((p) => [p.name, p])),
      saved = xiTeam(MYXI, by),
      kept = null,
      slot = 0,
      order = "games",
      count = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`,
      years = (p) => (p.from === p.to ? p.from : `${p.from}–${p.to}`),
      plain = (s) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(),
      short = (n) => E(n).replace(/^\S+\s+(?=[^\s†])/, "");
    try {
      kept = JSON.parse(localStorage.getItem(XI_KEY));
    } catch {}
    let team = kept ? xiTeam(kept, by) : { shape: saved.shape, xi: [...saved.xi] };
    box.innerHTML =
      `<h2>My Coventry XI</h2><p>My best Coventry team from the ${list.length} players I've seen play for the first team. Tap a shirt to choose a player.</p>` +
      `<div class="tools xi-tools"><label>Formation <select id="xiShape">${Object.keys(XI_SHAPES).map((k) => `<option>${k}</option>`).join("")}</select></label><button type="button" id="xiClear">Clear the team</button><button type="button" id="xiReset">Back to my saved XI</button><button type="button" id="xiCopy">Copy the team</button></div>` +
      `<p class="xi-said" role="status"></p><textarea class="xi-text" readonly hidden aria-label="The team as text"></textarea>` +
      `<div class="xi-wrap"><div class="xi-pitch"></div><div class="xi-side"></div></div>` +
      `<p class="meta">First-team games I was at, friendlies included. Games spent on the bench don't count. Goals are the ones with a recorded scorer, and shootout penalties are left out.</p>` +
      `<dialog class="xi-pick" aria-labelledby="xiFor"><div class="xi-head"><h3 id="xiFor"></h3><button type="button" class="xi-x" aria-label="Close">✕</button></div><input id="xiFind" type="search" placeholder="Find a player" aria-label="Find a player"><div class="mem-filter">${[["games", "Most games"], ["goals", "Most goals"], ["name", "A to Z"]].map(([k, t]) => `<button type="button" data-xo="${k}">${t}</button>`).join("")}</div><div class="xi-list"></div><button type="button" class="xi-out">Leave this place empty</button></dialog>`;
    let q = (s) => box.querySelector(s),
      dlg = q("dialog"),
      jobs = () => XI_SHAPES[team.shape].flat(),
      say = (t) => (q(".xi-said").textContent = t);
    function draw() {
      let i = 0,
        job = jobs(),
        picked = team.xi.filter(Boolean).map((n) => by[n]),
        total = (k) => picked.reduce((a, p) => a + p[k], 0),
        inGame = {};
      picked.forEach((p) => p.ids.forEach((id) => (inGame[id] = (inGame[id] || 0) + 1)));
      let most = Math.max(0, ...Object.values(inGame)),
        same = Object.keys(inGame)
          .filter((id) => inGame[id] === most)
          .map((id) => MID[id])
          .sort((a, b) => b.iso.localeCompare(a.iso)),
        top = [...picked].sort((a, b) => b.goals - a.goals)[0];
      q("#xiShape").value = team.shape;
      q("#xiClear").disabled = !picked.length;
      q("#xiCopy").disabled = !picked.length;
      q("#xiReset").hidden = !saved.xi.some(Boolean) || JSON.stringify(saved) === JSON.stringify(team);
      q(".xi-text").hidden = true;
      say("");
      q(".xi-pitch").innerHTML = XI_SHAPES[team.shape]
        .map(
          (row) =>
            `<div class="xi-row">${row
              .map((r) => {
                let k = i++,
                  p = by[team.xi[k]];
                return `<button type="button" class="xi-slot${p ? "" : " empty"}${k ? "" : " gk"}" data-xi="${k}" aria-label="${EA(p ? `${r}: ${E(p.name)}, ${count(p.games, "game")}, ${count(p.goals, "goal")}. Change` : `${r}: choose a player`)}"><svg viewBox="0 0 48 44" aria-hidden="true"><path d="M16 3 4 9 1 20l8 3v18h30V23l8-3-3-11-12-6c-2 5-14 5-16 0z"/></svg><i>${p ? count(p.games, "game") : "+"}</i><b>${p ? short(p.name) : r}</b>${p ? `<span>${p.goals ? "⚽ " + p.goals : "No goals"}</span>` : ""}</button>`;
              })
              .join("")}</div>`,
        )
        .join("");
      q(".xi-side").innerHTML =
        statCards([
          [total("games").toLocaleString(), "Games between them", "👀", picked.length < 11 ? `${picked.length} of 11 picked` : `${total("starts").toLocaleString()} as starters`],
          [total("goals").toLocaleString(), "Goals between them", "⚽", top?.goals ? `${E(top.name)} has the most, ${top.goals}` : "none seen yet"],
        ]) +
        (picked.length > 1
          ? `<p class="xi-same">${
              most > 1
                ? `${most === picked.length ? `<b>All ${most} of them</b> played in the same game` : `The most I've seen in one game is <b>${most} of the ${picked.length}</b>,`} ${same.length === 1 ? "once" : `${same.length} times`}${same.length === 1 ? ":" : ". Most recent:"} <a href="#${same[0].id}">${E(same[0].home)} ${same[0].hs}–${same[0].as} ${E(same[0].away)}</a>, ${E(nice(same[0].iso))}.`
                : "I never saw any two of them in the same game."
            }</p>`
          : "") +
        (picked.length
          ? `<table class="table xi-table"><thead><tr><th scope="col">Player</th><th scope="col">Seen</th><th scope="col">Games</th><th scope="col">Goals</th></tr></thead><tbody>${team.xi
              .map((n, k) => {
                let p = by[n];
                return p ? `<tr><td>${plink(n)}<span class="sub">${job[k]}</span></td><td>${years(p)}</td><td><b>${p.games}</b></td><td><b>${p.goals}</b></td></tr>` : "";
              })
              .join("")}</tbody></table>`
          : `<p>No one picked yet. Start with the goalkeeper, or anywhere you like.</p>`);
    }
    function change() {
      draw();
      try {
        localStorage.setItem(XI_KEY, JSON.stringify({ formation: team.shape, players: team.xi }));
      } catch {}
    }
    function options() {
      let find = plain(q("#xiFind").value),
        rows = list.filter((p) => p.keeper === (slot === 0) && plain(p.name).includes(find));
      if (order === "goals") rows.sort((a, b) => b.goals - a.goals || b.games - a.games);
      if (order === "name") rows.sort((a, b) => a.name.localeCompare(b.name));
      let job = jobs()[slot],
        groups = [[], [], []];
      rows.forEach((p) => groups[slot ? xiFit(p.name, job) : 0].push(p));
      box.querySelectorAll("[data-xo]").forEach((b) => {
        b.classList.toggle("on", b.dataset.xo === order);
        b.setAttribute("aria-pressed", b.dataset.xo === order);
      });
      q(".xi-list").innerHTML =
        groups
          .map((g, k) => (g.length && slot ? `<h4>${["Plays here", "Could play here: exact position not known", "Everyone else"][k]} (${g.length})</h4>` : "") + g.map(row).join(""))
          .join("") || "<p>No player found.</p>";
      q(".xi-list").scrollTop = 0;
      function row(p) {
            let at = team.xi.indexOf(p.name),
              note = [posText(p.name), at === slot ? "here now" : at >= 0 ? (team.xi[slot] ? "in the team, will swap" : "in the team, will move") : years(p)].filter(Boolean).join(" · ");
            return `<button type="button" data-xp="${EA(p.name)}" class="${at >= 0 ? "in" : ""}">${avatar(p.name, true)}<span><b>${E(p.name)}</b><span class="sub">${note}</span></span><span class="xi-n">${count(p.games, "game")}<br>${count(p.goals, "goal")}</span></button>`;
      }
    }
    function shut() {
      dlg.close();
      q(`[data-xi="${slot}"]`)?.focus();
    }
    q(".xi-pitch").onclick = (e) => {
      let b = e.target.closest("[data-xi]");
      if (!b) return;
      slot = +b.dataset.xi;
      q("#xiFor").textContent = "Choose: " + jobs()[slot].toLowerCase();
      q("#xiFind").value = "";
      q(".xi-out").hidden = !team.xi[slot];
      options();
      dlg.showModal();
    };
    q("#xiFind").oninput = options;
    dlg.onclick = (e) => {
      let o = e.target.closest("[data-xo]"),
        p = e.target.closest("[data-xp]");
      if (o) {
        order = o.dataset.xo;
        options();
      } else if (p || e.target.closest(".xi-out")) {
        let n = p ? p.dataset.xp : null,
          at = n ? team.xi.indexOf(n) : -1;
        if (at >= 0) team.xi[at] = team.xi[slot];
        team.xi[slot] = n;
        change();
        shut();
      } else if (e.target === dlg || e.target.closest(".xi-x")) shut();
    };
    // Keep players in the same job where the new formation has it, then fit the rest in from the back
    q("#xiShape").onchange = (e) => {
      let kind = (j) => j.replace("wing-back", "back").replace(/^(Left|Right) midfielder/, "$1 wing"),
        was = jobs(),
        rest = team.xi.map((n, k) => [n, kind(was[k])]);
      team.shape = e.target.value;
      let xi = jobs().map((j) => {
        let k = rest.findIndex((x) => x[1] === kind(j));
        return k < 0 ? undefined : rest.splice(k, 1)[0][0];
      });
      team.xi = xi.map((n) => (n === undefined ? rest.shift()[0] : n));
      change();
    };
    q("#xiClear").onclick = () => {
      team.xi = Array(11).fill(null);
      change();
    };
    q("#xiReset").onclick = () => {
      team = { shape: saved.shape, xi: [...saved.xi] };
      draw();
      try {
        localStorage.removeItem(XI_KEY);
      } catch {}
    };
    q("#xiCopy").onclick = async () => {
      let job = jobs(),
        text = `My Coventry XI (${team.shape})\n` + team.xi.map((n, k) => `${job[k]}: ${n || "not picked"}`).join("\n"),
        t = q(".xi-text");
      try {
        await navigator.clipboard.writeText(text);
        say("Copied. You can paste it into a message.");
      } catch {
        t.value = text;
        t.hidden = false;
        t.select();
        say("Copy the team from the box below.");
      }
    };
    draw();
  });
  // Overview: a way in to the newest year
  {
    let y = YEARS[0],
      t = tally(yearGames(y));
    if (t.g) {
      $("otd").insertAdjacentHTML(
        "beforebegin",
        `<button type="button" class="yr-open"><span>🎉</span><span><b>My ${y} in football${yearSoFar(y) ? " so far" : ""}</b><span class="sub">${plural(t.g, "Coventry game")} · ${plural(t.w, "win")} · ${Math.round(yearMiles(yearGames(y))).toLocaleString()} miles</span></span><span>→</span></button>`,
      );
      $("home").querySelector(".yr-open").onclick = () => go({ v: "year", s: y });
    }
  }
  // Open whatever the URL points at (a tab, player or match) as the first history entry
  {
    let s = parseHash();
    history.replaceState({ ...s, n: 0 }, "", s.v === "home" ? location.pathname + location.search : location.href);
    render(s);
  }
}
$("main").innerHTML = "<p>Loading match data…</p>";
// data/fixtures.json (upcoming games, edited by hand) is optional: the site still works without it
let FIXTURES = { coventry: [], extra: [] };
// data/connections.json: when each player who also played for another club was at Coventry
let SPELLS = {};
// data/positions.json: where each Coventry player plays, main position first (codes are in POS_NAMES)
let POSITIONS = {};
// data/my-xi.json: the team My Coventry XI opens on; data/goalkeepers.json: who can go in goal there
let MYXI = {},
  KEEPERS = new Set();
// index.html starts these downloads (window.DATA) before this file arrives, to save time.
let load = (n) => window.DATA[n];
let optional = (n) =>
  load(n)
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
Promise.all([
  load("football").then((r) => {
    if (!r.ok) throw new Error(r.status + " " + r.statusText);
    return r.json();
  }),
  ...["fixtures", "crests", "shootouts", "subs", "grounds-photos", "photos", "grounds-geo", "league-finishes", "tickets", "programmes", "season-tickets", "programme-checklist", "connections", "my-xi", "goalkeepers", "positions", "promotion-season"].map(optional),
])
  .then(([d, f, c, so, sb, gp, mp, geo, lf, tk, pg, st, ck, cn, xi, gk, ps, sy]) => {
    if (sy?.chapters) STORY = sy;
    if (ps?.players) POSITIONS = ps.players;
    if (xi?.players) MYXI = xi;
    if (gk?.goalkeepers) KEEPERS = new Set(gk.goalkeepers);
    if (cn?.players) SPELLS = cn.players;
    if (tk?.matches) TICKETS = tk.matches;
    if (pg?.matches) PROGRAMMES = pg.matches;
    // A ticket or programme for two games shows on both match pages, but only once in My Collection
    for (let all of [TICKETS, PROGRAMMES]) for (let x of Object.values(all).flat()) for (let id of x.also || []) all[id] = [all[id] || [], { ...x, also: null, shared: true }].flat();
    if (st?.cards) SEASONTIX = st.cards;
    if (ck?.owned) CHECKLIST = ck;
    if (sb?.subs) SUBS = sb.subs;
    if (lf?.seasons) FINISHES = lf.seasons;
    if (geo?.grounds) GEO = geo.grounds;
    if (mp?.matches) MPHOTOS = mp.matches;
    if (mp?.videos) MVIDEOS = mp.videos;
    if (so?.shootouts) SHOOTOUTS = so.shootouts;
    if (gp?.grounds) GPHOTOS = gp.grounds;
    DB = d;
    DB.players = buildPlayers(DB.matches);
    if (f) FIXTURES = f;
    if (c?.teams) CRESTS = c.teams;
    if (CRESTS_ON && CRESTS["Coventry City"]) {
      let hc = document.querySelector("header svg.crest"),
        img = new Image();
      img.className = "crest";
      img.alt = "Coventry City";
      img.referrerPolicy = "no-referrer";
      img.onload = () => hc && hc.replaceWith(img);
      img.src = CRESTS["Coventry City"];
    }
    start();
  })
  .catch((err) => {
    $("main").innerHTML =
      `<h2>Could not load data/football.json</h2><p>${E(err.message)}</p><p class="meta">If you opened index.html straight from your computer, run a local server instead (for example <code>python -m http.server</code> in this folder) and open http://localhost:8000.</p>`;
  });
