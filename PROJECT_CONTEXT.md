# Project context

For whoever goes on working here, human or AI. Read `CLAUDE.md` first for the rules and the structure. State: 2 January 2027, version 0.2.0.

## What it is for

The players on websites jump too far, hide the quality and all use other keys. MediaControlLayer puts the same controls on the video that is there, instead of bringing a player of its own, which would break on many sites. Firefox comes first, Chrome runs from the same source.

## Wishes of the owner

- Arrow keys small jumps, Shift larger, Ctrl very large. Mute and the like by key.
- On as many sites as possible. The quality can be chosen by hand.
- Picture adjustment with everything that can usually be set, except sharpness: it made videos stutter and was taken out in 0.2.0.
- Jumps of 10, 30 and 60 seconds. An overview of the keys on E, never hard coded, always as the user has set them.
- It must not break on any page: an error in one part never stops the others.
- User interface, README and manual in German and English. The README format follows the kit (D14), because the website is built from it: one `###` line, main picture, `MANUAL.md` and `ANLEITUNG.md`, pictures ending in `-en` and `-de`.

**Left out on purpose** (decided by the owner, do not bring up again without a reason): sound delay, volume over 100 %, night mode, faster silent parts, double click zones, single frames, subtitles, blocking autoplay, screenshots, picture in picture, special ways for Netflix.

## Next

- Version 2: bookmarks in a video with a note, copied as Markdown or chapter marks.

## Decisions and why

- **No own player, no data on HTML.** Messages and panel live in the browser's top layer (popover) in a shadow root, so no page covers or styles them, also in fullscreen.
- **What is shown never stops what a key does** (`safely` in `content/main.js`). `tests/browser/run.js` has pages that fight back ("odd pages"), damaged settings and wild key presses.
- **Listeners on window and document go through `MCL.listen`** (`content/lasting.js`): `document.open` takes them off, and the keys would be dead.
- **The overview is made from the settings** (`keys.overview`), a new key only needs its place in `GROUPS`.
- **`edition` in the settings** tells changed defaults from what the user chose.
- **Nothing on the video is blurred** (no `backdrop-filter`) and no filter with `feConvolveMatrix`: both cost the video its rhythm.
- **Keys are caught at `document_start` on the window, before the page.** Arrow up, down and Space only when the video is in use, or pages could not be scrolled any more (`takesScrollKeys` in `shared/logic.js`).
- **A frame without a video passes keys on** to the frame that has one. The background keeps no state, because browsers stop it at any time.
- **Quality in three steps**: the player's own interface; the library behind it, caught when the page sets `Hls`, `dashjs` or `shaka`; at last the stream's list is trimmed to one quality, which needs a reload.
- **Embedded Vimeo** answers questions to the sender. Asked from its own window it takes its answer for the next question, without end: `page/bridge.js` catches the answers.
- **Netflix gets no jumps**, its player stops with an error when moved from outside.
- **Positions are stored under a hash**, so the storage is no list of watched videos.
- **Geometry uses `translate`, `rotate`, `scale`**, not `transform`, which pages use themselves.

## Must not break

- The Gecko ID in `build.js`. Firefox would not see an update any more.
- Typing, sliders and scrolling of the page.
- The stored settings: `settings`, `sites`, `positions` in `storage.local`.

## Known limits

- Twitch and players with a loading of their own: no choice of quality.
- JW Player is only tested with a stand-in, because it is not free.
- Chrome installs it unpacked, there is no entry in the Chrome store.
