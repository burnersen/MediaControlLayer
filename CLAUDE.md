# Instructions for AI in this project

Applies to every AI working here (`AGENTS.md` points here). This file is public: only write what anyone may read. Private notes go to `_notes/` (not committed).

## Basis

- This project follows the **dev-starterkit** (`burnersen/dev-starterkit`, private). Kit version when created: **3.26**, no template (browser extension). Before larger work, fetch the kit, read `00-INDEX.md` and only the guides the task needs.
- **Language**: everything written into this repo is English, except the German user interface, `README.de.md`, `ANLEITUNG.md` and the German part of the release notes. The chat with the user is German, casual, without dashes.
- First say how you understood the task, wait for an okay on anything larger. When something does not work, name two or three ways that would.
- The state of the project, decisions and open points are in `PROJECT_CONTEXT.md`. Keep it up to date.

## Profile

| | |
|---|---|
| Purpose | the same controls for every video on nearly every website |
| Visibility | public |
| Language of the user interface | German and English, like the browser, can be switched |
| Platforms | Firefox 142+, Chrome 119+ (Manifest V3, one source) |
| License | GPL-3.0-only |

## Commands

```
npm ci --ignore-scripts
npm test                     # logic, without a browser
node build.js                # dist/firefox and dist/chrome
npm run lint                 # Mozilla's check
npm run test:chrome          # needs: npx playwright install chromium
npm run test:firefox         # needs Firefox and geckodriver (FIREFOX_BIN, GECKODRIVER)
node tests/browser/run.js chrome quality     # only the tests with "quality" in the name
node tests/browser/shots.js  # new pictures for README and manual (needs ffmpeg)
```

Release: write `.github/release-notes/1.2.3.md`, then "Release > Run workflow" with the version, first as a dry run.

## Structure

| Place | What it does |
|---|---|
| `src/shared/` | tables and logic without a browser: settings, keys, texts, numbers |
| `src/content/main.js` | keys, wheel, events of the videos, messages between frames |
| `src/content/videos.js` | finds videos and decides which one is meant |
| `src/content/picture.js` | the picture of the video |
| `src/content/reverse.js` | plays backwards: fetches a part forwards, shows its pictures in reverse |
| `src/content/frames.js` | one picture on or back |
| `src/content/screenshot.js` | the picture as a file |
| `src/content/ui.js`, `parts.js` | messages, panel and overview of the keys on the video, and their building blocks |
| `src/content/lasting.js` | listeners that survive a page writing itself anew |
| `src/page/` | runs in the page's own world: talks to players, trims stream lists |
| `src/background.js` | passes messages on, the only writer of the storage |
| `src/popup/`, `src/options/`, `src/ui/` | the two pages, house style of the kit |
| `build.js`, `sign.js` | the two manifests, Mozilla's signature |
| `tests/` | `*_check.js` without a browser, `browser/` in real ones |

Rules: a new setting needs its line in `shared/settings.js`, both texts in `shared/i18n.js` and its place in `options.js` (the tests say so). Data never goes into a page as HTML. No permission beyond `storage` and the websites. Nothing is ever sent anywhere.

## Before every commit

`npm test`, `npm run lint`, both browsers for changes in `src/`, and `bash <kit>/tools/check-project.sh .` README, manual and release notes in both languages when something changes for users.

## The kit learns along

If something comes up that helps other projects too, add it to the kit right away and tell the user in one sentence (`21-kit-learns.md` of the kit). No pull request is merged and nothing released before that.
