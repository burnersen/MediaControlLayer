<div align="center">

# MediaControlLayer

### The same good controls for every video, in Firefox and Chrome

**Small jumps with the arrow keys, larger ones with Shift, very large ones with Ctrl.** Plus speed, quality, picture and loop, on nearly every website and always with the same keys.

[![CI](https://github.com/burnersen/MediaControlLayer/actions/workflows/ci.yml/badge.svg)](https://github.com/burnersen/MediaControlLayer/actions/workflows/ci.yml)
[![Firefox 142+](https://img.shields.io/badge/Firefox-142%2B-FF7139?logo=firefoxbrowser&logoColor=white)](#-requirements)
[![Chrome 119+](https://img.shields.io/badge/Chrome-119%2B-4285F4?logo=googlechrome&logoColor=white)](#-requirements)
[![License: GPLv3](https://img.shields.io/badge/License-GPLv3-blue)](#-license)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-Support%20me-FF5E5B?logo=kofi&logoColor=white)](https://ko-fi.com/burnersen)

**English** · [Deutsch](README.de.md)

**[⬇️ Download the latest release](https://github.com/burnersen/MediaControlLayer/releases/latest)** · **[🌐 Website](https://tech.burnersen.de/en/tools/mediacontrollayer-en/)** · **[☕ Buy me a coffee](https://ko-fi.com/burnersen)**

*Free for everyone, at home or at work. Open source under the [GPLv3](#-license).*

![A jump of thirty seconds, shown on the video with the new time](screenshots/01-jump-en.png)

</div>

> 💜 **Using MediaControlLayer and happy with it?** A ⭐ on GitHub is the easiest way to let me know. Or
> [tell me what you use it for](https://github.com/burnersen/MediaControlLayer/issues/new), I read every message.

---

## ⚡ 30 seconds, no manual

**Firefox:** open `MediaControlLayer-firefox.xpi` from the [latest release](https://github.com/burnersen/MediaControlLayer/releases/latest) in Firefox and confirm.

**Chrome:** unpack `MediaControlLayer-chrome.zip`, open `chrome://extensions`, switch on **Developer mode**, click **Load unpacked** and choose the folder.

Then reload the page with the video and press an arrow key.

## 📸 What it looks like

**Press E and see all your keys**, always the way you have set them:

![All keys with what they do, shown on the video](screenshots/06-keys-en.png)

| Adjust the picture (B) | Choose the quality (Q) |
|---|---|
| ![The panel for the picture with sliders for brightness, contrast and more](screenshots/02-picture-en.png) | ![The list of qualities on the video](screenshots/03-quality-en.png) |

The [settings](MANUAL.md#settings) and the [button in the toolbar](MANUAL.md#the-button-in-the-toolbar) are shown in the manual.

## ✨ What it does

| Key | What happens |
|---|---|
| ← → | 10 seconds back or forward |
| Shift + ← → | 30 seconds |
| Ctrl + ← → | 60 seconds |
| , and . | Exactly one frame back or forward |
| U | Back to before the last jump |
| ↑ ↓, M | Volume, mute |
| Space, F | Pause, fullscreen |
| **J, K, L** | **Backwards, pause or play, forwards, like in a video editor.** Each press of J or L is faster: 1×, 2×, 4×, 8× |
| S, D, R | Slower, faster, normal |
| G, H | Your usual speed (1.25×), quick look (1.75×) |
| X held down | Double speed until you let go |
| A | Loop: start, end, off |
| Q, B | Choose the quality, adjust the picture |
| P | Save the picture as PNG or JPG, in the full size of the video |
| 0 to 9 | Jump to 0 to 90 % |
| **E** | **Shows all your keys on the video** |

- **Every key and every number can be changed**, also the length of the jumps.
- **Quality as you want it:** choose it on the video, or set a wish like "1080p everywhere". If a video does not have it, the next lower one is taken.
- **Adjust the picture:** brightness, contrast, saturation, gamma, warmth, hue, zoom, turn, mirror, crop black bars away.
- **Remembers for each site:** speed, quality and picture. Long videos carry on where you stopped.
- **Pauses by itself**, if you want, when you change the tab or the window.
- **Stays out of the way:** typing, sliders and scrolling keep working, and it can be switched off for single sites.
- **No data leaves your browser.** No account, no statistics, no connection of its own.

## 💻 Requirements

Firefox 142 or newer, or Chrome 119 or newer (also Edge, Brave, Vivaldi), on a computer.

Not every site can be steered completely. The keys work with nearly every video. The quality can only be chosen where the player offers several and lets itself be steered. Services with copy protection like Netflix are left out on purpose. Details are in the [manual](MANUAL.md#where-it-has-limits).

## 📖 More

- [Manual](MANUAL.md): every function, all settings, limits, help when something does not work
- [Notes on each version](https://github.com/burnersen/MediaControlLayer/releases)

## 📜 License

GPL-3.0-only, see [LICENSE](LICENSE). Free to use, at home and at work, without any warranty. The extension contains no code of other projects, except the small public domain hash cyrb53 by bryc.

## 💬 Feedback

Found a bug or have an idea? [Open an issue](https://github.com/burnersen/MediaControlLayer/issues). Please name the website, the browser and the key you pressed.
