# My Football History

The site is `index.html` plus two files:

- `data/football.json` holds every match, line-up, goal, card, ground and fixture. It is the site's database.
  Player records are not stored in it: `js/app.js` works them out from the line-ups, which halves the download.
- `js/app.js` draws all the pages from that file. Season lists, head-to-heads, player pages, records, statistics, ground progress and the match links are all worked out from it, so nothing on the pages is typed in by hand.

Two things keep loading quick: `index.html` starts downloading the data files straight away, and each tab is drawn
the first time it is opened (`onFirstOpen` in `js/app.js`) rather than all at once. A new data file needs adding to
the list at the top of `index.html` as well as in `js/app.js`.

## Updating the site with new matches

1. Add the new match to the Football KPI workbook as usual (Visit Log, plus Goal Events, Card Events, Player Minutes and Opposition Appearances, or the Youth & Other sheets).
2. Save the workbook in Excel so its formula values are up to date.
3. From this folder, run:

   ```
   pip install openpyxl        # first time only
   python scripts/build_data.py "path/to/Football KPI.xlsx"
   ```

4. Commit and push `data/football.json`. GitHub Pages republishes within a minute or two.

The script prints the number of matches and the latest one, so you can check it picked up the new game.

## Notes

- The workbook itself is not stored here, because this repository is public.
- Opposition starters' substitution minutes are not in the workbook. The script keeps the ones already in `data/football.json`, so they are not lost on a rebuild.
- Own goals are shown on the match card but not counted in a player's goal total.
- To preview locally, run `python -m http.server` in this folder and open http://localhost:8000. Opening `index.html` directly from disk will not load the data.

## Managers

Both managers show above each line-up and open a page with every game seen under them. They come from the workbook's
Selection History, Opposition Selections and Youth & Other Selections sheets; joint managers are written "A / B".
A manager who was also seen as a player is linked to their player page by name. If the two are different people,
add the name to `NOT_THE_PLAYER` in `js/app.js`.

## Referees

Every referee name opens a page with the games they took charge of. Names come from the Visit Log's Referee column and
cards from the match events. If the workbook spells one referee two ways, add the name to `REFEREE_RENAMES` in
`scripts/build_data.py`. Mark Haywood and Mark Heywood are two different people.

## Coventry connections

The Coventry Connections tab lists players seen for another club who also played for Coventry. Their dates at Coventry
are in `data/connections.json`, made from the workbook by `scripts/build_connections.py`; run it after
`scripts/build_data.py`. It warns about anyone seen for both who has no dates: add them to `EXTRA` in the script.

## Player positions

The workbook has no positions, so they are kept by hand in `data/positions.json` for Coventry players only: short codes,
main position first (the note at the top of the file explains them). They show on the Players tab, on player pages and in
My Coventry XI, which lists the players who fit a place first but never stops anyone being picked outfield. Add a line for
each new Coventry player. Who can go in goal still comes from `data/goalkeepers.json`.

## Competition records

Records > Competitions is worked out from the matches, so there is nothing to update by hand. The Coventry boards count
first-team games only; the "All games I've seen" boards count every game.

## In Memoriam tab

The list of people comes from the workbook's **Player Memorials** sheet, which gives the date of death and the first source. Dates of birth and a second source are kept by hand in `data/memorial-extra.json`, because the workbook doesn't hold them. When someone is added to Player Memorials, add a matching entry to that file. The build script then works out their age and the last game you saw them in, whether they played, managed or refereed it.

## Next matches

The Overview's "Next 5 matches" list comes from `data/fixtures.json`, which you can edit on GitHub without running anything.

- `coventry` holds Coventry's fixtures.
- To add any other game you plan to go to, copy the `_example` entry into the `extra` list and fill it in. It will appear in date order.
- Games drop off the list once their date has passed, or once the match has been logged from the workbook.

## Final league positions

The banner at the top of each season page (Seasons tab) comes from `data/league-finishes.json`, which is kept by
hand because the workbook doesn't hold it. When a season ends, copy the last line, change the season and figures,
and add `"move": "promoted"` or `"relegated"` if it applies. Until then the page says the season is in progress.

## My Years tab

A review of each calendar year, January to December, worked out from `data/football.json`. The newest year
fills in as games are added, and a new year appears once its first game is in. The figures count Coventry
first-team games only; youth and other games that year are listed separately on the same page.

## My match photos

Photos taken at games show on that game's match page (📷 My photos, click to enlarge, arrow keys to step through),
on the ground page (all my photos taken there) and as a 📷 count on match lists.

    python scripts/add_photos.py MATCH-000393 "path/to/photo folder"

The script turns each photo the right way up, shrinks it to 1280px (about 190 KB) plus a small thumbnail,
removes the EXIF data (location, phone details), saves them in `assets/photos/<match id>/` and lists them in
`data/photos.json`. Commit both. Keep the whole repository under about 1 GB (roughly 5,000 photos).

### Easier way: the photos inbox

Instead of looking up match IDs, drop photos into a `photos-inbox` folder here, in a sub-folder named by
the date of the game (`photos-inbox/2026-12-19` or `photos-inbox/2026-12-19 Bournemouth`), then run

    python scripts/add_photos.py --inbox

Each folder goes to the game logged on that date. Photos straight off the phone can go loose in
`photos-inbox` and are matched by the date they were taken. If two games were on the same day, add a team
name to the folder. Added photos move to `photos-inbox/_added`; anything it can't match stays put and is
listed with the reason. The inbox itself is never uploaded to GitHub.

## My match tickets and programmes

A photo of my ticket shows on its match page (🎟️ My ticket). Images are in `assets/tickets/<match id>.jpg`, listed in
`data/tickets.json`. This repository is public, so paint over names, supporter numbers, ticket numbers and barcodes
in the image itself before adding it, and never commit the original photo.

The programme checklist in My Collection reads `data/programme-checklist.json`. To refresh it, export the tick list and
run `python scripts/update_checklist.py <export.jsonl>`. Games in its hand-kept `digital` list show as "Digital only"
and those in `none` as "No official programme"; both lists are carried over.

Programme covers work the same way: `assets/programmes/<match id>.jpg`, cropped to the cover, listed in
`data/programmes.json`. A game with both shows them side by side.
The "My Collection" tab has a page of all the tickets, one of all the programmes and one of all
the match photos, with a season picker. They fill themselves from these two files and `data/photos.json`.
