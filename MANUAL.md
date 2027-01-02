# MediaControlLayer: manual

**English** · [Deutsch](ANLEITUNG.md) · [Back to the overview](README.md)

## Install

**Firefox**

1. Open `MediaControlLayer-firefox.xpi` from the [latest release](https://github.com/burnersen/MediaControlLayer/releases/latest) in Firefox.
2. Confirm the installation. Firefox says that the extension may read and change data on all websites. It needs that, because videos can be anywhere. It sends nothing anywhere.

The file is signed by Mozilla, so it stays installed after a restart.

**Chrome, Edge, Brave, Vivaldi**

1. Unpack `MediaControlLayer-chrome.zip` into a folder that stays where it is.
2. Open `chrome://extensions` and switch on **Developer mode**.
3. Click **Load unpacked** and choose the folder `MediaControlLayer`.

Pages that were open before have to be loaded again once.

**Update:** Firefox: open the new file as above. Chrome: replace the contents of the folder and click the round arrow on `chrome://extensions`. Your settings stay. The extension never looks for updates by itself.

## All keys at a glance

![All keys with what they do, shown on the video](screenshots/06-keys-en.png)

**E** shows your keys on the video. Any other key closes the overview and does what it always does, a click anywhere only closes it, and after 8 seconds it goes away by itself. It always shows the keys as you have set them, also the lengths of the jumps and your speeds.

## Jump

![A jump of thirty seconds, shown on the video with the new time](screenshots/01-jump-en.png)

The arrow keys jump 10 seconds, with Shift 30, with Ctrl 60. The keys 0 to 9 jump to 0 to 90 % of the video. All lengths can be changed.

**U** goes back to before the last jump, like "back" in the browser. Several presses in a row count as one jump. It also works after a click on the page's own bar, and pressing it again goes back further.

In a live stream you can jump as far back as the site keeps it.

## Choose the quality

![The list of qualities on the video](screenshots/03-quality-en.png)

**Q** opens the list of qualities the player offers. What you choose is remembered for the site. In the settings you can set a wish for all sites, for example 1080p. If a video does not have it, the next lower one is taken.

Some players offer no way to change the quality from outside. Then the extension shortens the list of qualities the player loads, which only works when the page is loaded again. The panel says so and has a button for it.

## Adjust the picture

![The panel for the picture with sliders for brightness, contrast and more](screenshots/02-picture-en.png)

**B** opens the sliders. A double click on a slider sets it back.

- **Brightness, contrast, saturation, gamma, warmth, hue, grey, sepia, invert**
- **Black bars:** crop them away or stretch the picture over them. Bars that are part of the film itself go away with **Zoom**.
- **Zoom and move**, **turn** by 90°, **mirror**, **upside down**

The picture is remembered for the site. Gamma and warmth need more power from the computer than the others. If a 4K video starts to stutter, set these two back first.

## Speed

**S** and **D** change the speed in steps of 0.05. **G** is your usual speed (1.25×), **H** the one for a quick look (1.75×); the same key again goes back to normal. While **X** is held down, the video runs at double speed. **R** is normal speed.

The speed is remembered for the site. Live streams always start at normal speed.

## Loop

**L** sets the start, **L** again the end, and the part repeats. The third press ends it.

## Carry on where you stopped

Videos longer than 5 minutes start where you stopped last time. **U** goes back to the beginning. If the site does this itself, or a link names a place in the video, the extension keeps out of it.

The places are stored under a number made from the address, never as a list of what you watched. In private windows nothing is stored at all.

## Mouse wheel

In fullscreen the wheel over the video changes the volume, with Shift it jumps. In the settings this can be switched off, or switched on outside of fullscreen too. The page then does not scroll while the mouse is over a video.

## The button in the toolbar

![The small window of the button with speed, quality and the switch for the site](screenshots/05-popup-en.png)

Here you switch the extension on or off for the site, and choose whether it pauses when you change the tab or the window.

## Settings

![The settings page with all keys](screenshots/04-settings-en.png)

Click on a key and press the new one. Esc leaves it as it was, Backspace takes it away. Keys used twice are shown in red. Everything that was remembered for a site is listed under **Remembered** and can be deleted there.

## When does a key belong to the video, and when to the page?

- While you type in a field, every key belongs to the field.
- Arrow up, arrow down and Space scroll the page until you use the video: play it with sound, click on it or go to fullscreen. A click next to the video gives these keys back to the page.
- Silent videos that only decorate a page are left alone.
- On TikTok and YouTube Shorts, arrow up and down still change to the next clip.

## Where it has limits

- **No extension works on every site.** Browsers lock their own pages and their stores.
- **Quality** can be chosen on YouTube, in embedded Vimeo videos, and with players made with hls.js, dash.js, Shaka Player, video.js, JW Player or Plyr, which is a large part of the web. Players that load their video in a way of their own, Twitch for example, offer no choice here.
- **Netflix:** jumping from outside stops the video there with an error, so the arrow keys stay Netflix's own. Other services with copy protection are not tested.

## When something does not work

| Problem | What to do |
|---|---|
| Nothing happens on any key | Reload the page. After installing, this is needed once for pages that were open. Then look at the button in the toolbar: is it on for this site? |
| "The extension is not allowed to work on websites yet." | Click **Allow** next to the message. Firefox: also under Add-ons > MediaControlLayer > Permissions. |
| "The browser does not let this video start." | Browsers only let a video with sound start after a click on the page. Click on it once. |
| "This page does not allow fullscreen here." | The page has forbidden fullscreen for an embedded video. Open the video on its own site. |
| "This player offers no choice of quality." | See [limits](#where-it-has-limits). If the video has only just started, try again after a few seconds. |
| Another extension does the same | Two extensions for the same keys get in each other's way. Switch one of them off. |

## Build it yourself

You need Node.js 22.

```
npm ci --ignore-scripts
npm test
node build.js
```

The extensions are then in `dist/firefox` and `dist/chrome`. For a try in Firefox: `about:debugging` > This Firefox > Load Temporary Add-on, and choose `dist/firefox/manifest.json`. The tests in real browsers are `npm run test:chrome` and `npm run test:firefox`.
