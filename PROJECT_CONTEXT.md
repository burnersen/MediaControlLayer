# Project context

For whoever goes on working here, human or AI. Read `CLAUDE.md` first for the rules and the structure. State: 2 January 2027, version 0.3.0.

## What it is for

The players on websites jump too far, hide the quality and all use other keys. MediaControlLayer puts the same controls on the video that is there, instead of bringing a player of its own, which would break on many sites. Firefox comes first, Chrome runs from the same source.

## Wishes of the owner

- Arrow keys small jumps, Shift larger, Ctrl very large. Mute and the like by key.
- On as many sites as possible. The quality can be chosen by hand.
- Picture adjustment with everything that can usually be set, except sharpness: it made videos stutter and was taken out in 0.2.0.
- Jumps of 10, 30 and 60 seconds. An overview of the keys on E, never hard coded, always as the user has set them.
- J, K, L as in DaVinci Resolve (backwards, stop, forwards, faster with each press), comma and point for single frames, P for the picture in full size, PNG or JPG with a slider. Everything can be given another key.
- It must not break on any page: an error in one part never stops the others.
- User interface, README and manual in German and English. The README format follows the kit (D14), because the website is built from it: one `###` line, main picture, `MANUAL.md` and `ANLEITUNG.md`, pictures ending in `-en` and `-de`.

**Left out on purpose** (decided by the owner, do not bring up again without a reason): sound delay, volume over 100 %, night mode, faster silent parts, double click zones, subtitles, blocking autoplay, picture in picture, special ways for Netflix.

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
- **Backwards is made of parts that run forwards** (`reverse.js`). Jumping back picture by picture gave 9 pictures a second with 1080p H.264 and 1 to 4 with VP9 (without a graphics card), this way 20 and more, because every jump starts at the last full picture. Between two parts the video waits with speed 0, so the page hears no "pause". `volumechange`, `ratechange` and `ended` are kept from the page meanwhile. Loading further back in advance was tried and brought nothing measurable. Copy-protected videos are jumped through, because they cannot be drawn.
- **Single frames** (`frames.js`): Chrome says which frame it shows after a jump. Firefox only repeats the place asked for, so there the video runs over a few frames once to learn their length. `tests/site/media/count.webm` carries the number in every frame and proves it.
- **Screenshots without a new permission**: a link with `download`. When the page may not be read, `captureVisibleTab`. Firefox lets extensions read foreign videos, Chrome does not.
- **Fast speeds from L are never stored**; pausing goes back to the speed from before.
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
- Backwards: no sound, pictures 960 wide, and right after a jump into the middle it waits for what has to be loaded.
- Single frames in Firefox can be off by one in videos with an uneven rhythm.
- Files opened from the computer: Firefox 153+ and Chrome need the user's permission for that; the popup says so. In Chrome the screenshot of such a file is only the visible part.
- Not tried: backwards on the real YouTube (video data is blocked in the cloud), and fullscreen of a local file in Chrome (the headless one refuses it).
- Chrome installs it unpacked, there is no entry in the Chrome store.
