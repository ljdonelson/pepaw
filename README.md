# PePaw's Learning Games

Free learning games for the grandchildren, from pre-K through 8th grade, with daily time limits and weekly progress reports for each family.

(c) 2026 L J Donelson. All rights reserved.

## Files

| File | What it is |
|---|---|
| `index.html` | The portal: Who is playing, each child's games, and the Grown-ups area |
| `math.html` | Math Facts, pre-K to 8th grade |
| `spelling.html` | Spelling and Word Meanings |
| `map.html` | States and Capitals Map |
| `flashcards.html` | States and Capitals Flashcards |
| `portal.js` | Shared code: the current child, the daily timer, and saving to the family's Google Sheet |
| `schedule.json` | School spelling calendar (first new week and skipped weeks) |
| `OFL.txt` | Font license |
| `favicon.svg`, `favicon-32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `manifest.webmanifest` | The PePaw icon for browser tabs and home screens |

`Code.gs` is not uploaded here. It is pasted into each family's Google Sheet.

## Setting up a family's Google Sheet (once per family)

1. Make a new Google Sheet, for example "PePaw Family A".
2. Click Extensions > Apps Script. Delete what is there, paste all of `Code.gs`, and click Save.
3. Reload the sheet. Click PePaw > 1. Set up this family, and allow access when Google asks. If Google says the app is not verified, click Advanced, then Go to the project. Enter the family name, a grown-up PIN, and the weekly email addresses.
4. In Apps Script, click Deploy > New deployment > Web app. Set "Execute as: Me" and "Who has access: Anyone", click Deploy, and copy the Web app URL.
5. In the sheet, click PePaw > 2. Get the family setup link, paste the URL, and copy the link it shows.
6. Click PePaw > Turn on weekly emails.
7. Share the sheet with that family's parents as Viewer.

## Setting up a device

Open the family's setup link once on the device. Then tap Grown-ups, enter the PIN, and add the children.

## Changing the spelling calendar

Edit `schedule.json` on GitHub: set `first_new_week_opens` to the Monday after the break, and list any skipped weeks in `skip_weeks` (any date in that week, written as year-month-day).

## If Code.gs is updated later

Paste the new code into Apps Script, then click Deploy > Manage deployments > Edit (pencil) > Version: New version > Deploy. The web app URL stays the same, so the setup links keep working.
