# AH Pocket

A phone-friendly viewer for World of Warcraft: Forever auction house listings. It covers the EU and US regions, every ruleset, and the Horde, Alliance and Blackwater auction houses.

Every hour a GitHub Action reads the auction houses from Blizzard's API, adds item names, categories and icons, and publishes the site to GitHub Pages. There is no server to run.

## Setup

1. Add two repository secrets under Settings > Secrets and variables > Actions: `BLIZZARD_CLIENT_ID` and `BLIZZARD_CLIENT_SECRET`.
2. Under Settings > Pages, set Source to **GitHub Actions**.
3. Under Actions > Update listings, click **Run workflow**.

## Files

- `collector/item-stats.json` holds suffix bonuses and base stats for items that Blizzard's item data lacks, taken from [wowsims/forever](https://github.com/wowsims/forever) (MIT License)
- `collector/` fetches and prepares the data; regions and houses are listed in `collector/markets.mjs`
- `site/` is the web app; its text is in `site/strings/en.js`
- `.github/workflows/update.yml` is the hourly job

## Good to know

- The first run takes longer because it looks up every item once.
- Some items are missing from Blizzard's item data and appear as `Item #12345` under Unidentified.
- GitHub pauses scheduled jobs after 60 days without repository activity. Turn the job back on in the Actions tab.
- Item suffixes ("of the Monkey") come from the bonus ID table of [wowsims/forever](https://github.com/wowsims/forever), MIT License. New suffixes must be added to `collector/suffixes.mjs`.
- Never put the client secret in a file in this repository.

Unofficial fan project, not affiliated with or endorsed by Blizzard Entertainment.
