// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { logic, keys, settings, i18n } = require("./load.js")("shared/settings.js", "shared/logic.js", "shared/keys.js", "shared/i18n.js");
const plain = (value) => JSON.parse(JSON.stringify(value)); // out of the other room

test("a jump stays inside the video", () => {
  assert.equal(logic.jumpTarget(20, 3, 0, 90), 23);
  assert.equal(logic.jumpTarget(1, -3, 0, 90), 0);
  assert.equal(logic.jumpTarget(80, 60, 0, 90), 89.9);
  assert.equal(logic.jumpTarget(105, -60, 100, 130), 100, "a live stream has a start of its own");
  assert.equal(logic.jumpTarget(5, 3, 0, 0), 8, "length not known yet");
});

test("times and numbers are written for people", () => {
  assert.equal(logic.formatTime(83.9), "1:23");
  assert.equal(logic.formatTime(3723), "1:02:03");
  assert.equal(logic.formatTime(Infinity), "");
  assert.equal(logic.formatNumber(1.25, "de", 2), "1,25");
  assert.equal(logic.formatNumber(3, "de", 1), "3");
});

test("small steps do not add up to odd speeds", () => {
  let speed = 1;
  for (let i = 0; i < 7; i++) speed = logic.roundSpeed(speed + 0.05);
  assert.equal(speed, 1.35);
  assert.equal(logic.roundSpeed(-1), 0.1);
  assert.equal(logic.roundSpeed(99), 16);
});

test("the wanted quality, else the next lower one", () => {
  const levels = [2160, 1080, 720, 360].map((height) => ({ width: (height * 16) / 9, height }));
  assert.equal(logic.pickLevel(levels, 1080).height, 1080);
  assert.equal(logic.pickLevel(levels, 1440).height, 1080);
  assert.equal(logic.pickLevel(levels, 144).height, 360, "nothing lower: the lowest");
  assert.equal(logic.pickLevel(levels, "auto"), null);
  assert.equal(logic.pickLevel([{ height: 0, width: 0 }], 720), null);
  assert.equal(logic.pickLevel([{ width: 1920, height: 800, bitrate: 1 }, { width: 1280, height: 534, bitrate: 1 }], 1080).height, 800, "a wide film");
  assert.equal(logic.pickLevel([{ width: 1280, height: 720, bitrate: 1 }, { width: 1280, height: 720, bitrate: 9 }], 720).bitrate, 9);
});

test("the name of a quality", () => {
  assert.equal(logic.nominalHeight(1920, 800), 1080);
  assert.equal(logic.nominalHeight(3840, 1600), 2160);
  assert.equal(logic.nominalHeight(1080, 1920), 1080, "upright");
  assert.equal(logic.nominalHeight(1440, 1080), 1080, "4:3");
  assert.equal(logic.nominalHeight(0, 720), 720);
});

test("one site, one name", () => {
  assert.equal(logic.siteName("https://www.example.org/a?b"), "example.org");
  assert.equal(logic.siteName("https://m.example.org/"), "example.org");
  assert.equal(logic.siteName("about:blank"), "");
  assert.equal(logic.siteName("file:///film.mp4"), "file");
});

test("the place in a video is found again, without an address in the storage", () => {
  const key = logic.positionKey("https://example.org/watch?v=abc&t=10&utm_source=x#top", 600.4);
  assert.equal(key, logic.positionKey("https://example.org/watch?utm_medium=y&v=abc", 600));
  assert.notEqual(key, logic.positionKey("https://example.org/watch?v=abd", 600));
  assert.notEqual(key, logic.positionKey("https://example.org/watch?v=abc", 30), "an advert in the same player");
  assert.match(key, /^[0-9a-z]+$/);
  assert.ok(logic.hasStartTime("https://example.org/watch?v=a&t=90s"));
  assert.ok(!logic.hasStartTime("https://example.org/watch?v=t"));
});

test("picture: only what changed is kept, nonsense is not", () => {
  const normal = logic.cleanPicture(null);
  assert.equal(logic.pictureChanges(normal), null);
  assert.equal(logic.pictureFilter(normal), "");
  const p = logic.cleanPicture({ brightness: 999, contrast: "x", sharpness: 40, rotate: 45, mirror: 1, zoom: 150 });
  assert.deepEqual(plain(logic.pictureChanges(p)), { brightness: 300, zoom: 150 });
});

test("picture: black bars go away, and nothing leaves the player", () => {
  // A 16:9 film in a 21:9 player, the element fills the player.
  const element = { width: 2100, height: 900 };
  const content = { width: 1600, height: 900 };
  const box = { width: 2100, height: 900, offsetX: 0, offsetY: 0 };
  const of = (part) => plain(logic.geometry(logic.cleanPicture(part), element, content, box));
  const crop = of({ fit: "crop" });
  assert.deepEqual(crop.scale, [1.3125, 1.3125]);
  assert.deepEqual(crop.clip, { top: 107.14, right: 250, bottom: 107.14, left: 250 });
  assert.deepEqual(of({ fit: "stretch" }).scale, [1.3125, 1]);
  const turned = of({ rotate: 90 });
  assert.equal(turned.scale[0], 900 / 1600, "fits after turning");
  assert.deepEqual(of({ mirror: true }).scale, [-1, 1]);
  assert.deepEqual(of({ zoom: 50 }).clip, { top: 0, right: 0, bottom: 0, left: 0 });
});

const video = (part) => ({ fullscreen: false, touched: 0, left: false, muted: false, loop: false, controls: false, playing: false, visible: 1, share: 0.3, ...part });
test("which keys a video gets", () => {
  assert.ok(logic.isUsed(video({})), "a large video in view");
  assert.ok(!logic.takesScrollKeys(video({})), "but the page still scrolls");
  assert.ok(logic.takesScrollKeys(video({ playing: true })));
  assert.ok(!logic.takesScrollKeys(video({ playing: true, muted: true })), "silent clips in a feed");
  assert.ok(logic.takesScrollKeys(video({ touched: 1 })));
  assert.ok(!logic.takesScrollKeys(video({ touched: 1, left: true })), "a click elsewhere");
  assert.ok(logic.takesScrollKeys(video({ fullscreen: true, left: true })));
  assert.ok(logic.isUsed(video({ playing: true, visible: 0, share: 0 })), "sound from a video out of view");
  assert.ok(!logic.isUsed(video({ share: 0.05, muted: true, playing: true })));
  assert.ok(logic.isDecoration(video({ muted: true, loop: true })));
});

const press = (key, code, mods = {}) => keys.fromEvent({ key, code, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, getModifierState: () => false, ...mods });
test("names of keys", () => {
  assert.equal(press("ArrowLeft", "ArrowLeft", { ctrlKey: true }), "Ctrl+ArrowLeft");
  assert.equal(press("m", "KeyM"), "M");
  assert.equal(press("M", "KeyM", { shiftKey: true }), "Shift+M");
  assert.equal(press("z", "KeyY"), "Z", "German keyboard");
  assert.equal(press("\u044c", "KeyM"), "M", "Cyrillic keyboard");
  assert.equal(press("&", "Digit1"), "1", "French keyboard");
  assert.equal(press("4", "Numpad4"), "4");
  assert.equal(press("ArrowLeft", "Numpad4"), "ArrowLeft", "number lock off");
  assert.equal(press(" ", "Space"), "Space");
  assert.equal(press("Shift", "ShiftLeft", { shiftKey: true }), "");
  assert.equal(press("@", "KeyQ", { ctrlKey: true, altKey: true, getModifierState: () => true }), "@", "AltGr");
  assert.equal(press("+", "BracketRight"), "Plus");
  assert.equal(keys.label("Ctrl+Plus", "de"), "Strg + +");
});

test("settings: broken values fall back, known ones stay", () => {
  const clean = settings.clean({ jumpSmall: "5", jumpLarge: -4, osd: "yes", wheel: "always", quality: 720, keys: { mute: "K", nonsense: "A" }, other: 1 });
  assert.equal(clean.jumpSmall, 5);
  assert.equal(clean.jumpLarge, 0.1);
  assert.equal(clean.osd, true);
  assert.equal(clean.wheel, "always");
  assert.equal(clean.quality, 720);
  assert.equal(clean.keys.mute, "K");
  assert.equal(clean.keys.loop, "A");
  assert.equal(clean.keys.playStop, "", "K has gone to mute");
  assert.ok(!("nonsense" in clean.keys) && !("other" in clean));
  assert.deepEqual(plain(settings.cleanSite({ off: false, speed: 99, quality: "x", pauseOnTab: false })), { pauseOnTab: false });
});

test("no key is given twice from the start", () => {
  const used = Object.values(settings.KEYS).filter(Boolean);
  assert.equal(new Set(used).size, used.length);
});

// --- Overview of the keys

const lines = (stored, works, language = "en") => {
  const now = settings.clean(stored);
  const groups = keys.overview(now, settings.GROUPS, { language, text: (key, ...args) => i18n.text(language, key, ...args), format: (n) => logic.formatNumber(n, language, 2), works });
  return groups.flatMap(({ rows }) => rows.map((row) => `${row.text}: ${row.keys.map((part) => part.key || part.text).join(" ")}`));
};

test("the overview shows the keys as they are", () => {
  const normal = lines(null);
  for (const line of ["10 seconds: ← →", "30 seconds: Shift + ← →", "60 seconds: Ctrl + ← →", "My usual speed (1.25×): G", "To 0 to 90 %: 0 to 9", "Show all keys: E"]) assert.ok(normal.includes(line), line);
  assert.ok(lines(null, undefined, "de").includes("30 Sekunden: Umschalt + ← →"));
  assert.ok(!normal.some((line) => /Brighter|Zoom/.test(line)), "what has no key is not listed");
});

test("the overview follows every change", () => {
  const own = lines({ jumpSmall: 2.5, digits: false, speedCheck: 3, keys: { forwardSmall: "J", backSmall: "K", mute: "", backMedium: "", fullscreen: "Ctrl+Shift+F8", slower: "Alt+1", faster: "Plus", brighter: "W" } });
  for (const line of ["2.5 seconds: K J", "Larger jump forward: Shift + →", "Fullscreen: Ctrl + Shift + F8", "Slower, faster: Alt + 1 / +", "Quick look speed (3×): H", "Brighter: W"]) assert.ok(own.includes(line), `${line}\n${own.join("\n")}`);
  assert.ok(!own.some((line) => /Mute|0 to 90/.test(line)));
});

test("the overview never promises a key that does something else", () => {
  const own = lines({ keys: { ...settings.KEYS, mute: "F" } }); // F twice: the first one wins
  assert.ok(own.includes("Fullscreen: F"));
  assert.ok(!own.some((line) => line.startsWith("Mute")));
  const netflix = lines(null, (action) => !/^(back|forward|undoJump|percent|loop)/.test(action));
  assert.ok(!netflix.some((line) => /seconds|0 to 90|Loop/.test(line)));
  assert.ok(netflix.includes("Mute: M"));
});

test("new jump lengths, but never over what somebody chose", () => {
  const jumps = (stored) => ["jumpSmall", "jumpMedium", "jumpLarge"].map((name) => settings.clean(stored)[name]);
  assert.deepEqual(jumps(null), [10, 30, 60]);
  assert.deepEqual(jumps({ jumpSmall: 3, jumpMedium: 10, jumpLarge: 60, volumeStep: 2 }), [10, 30, 60], "saved by 0.1.0");
  assert.deepEqual(jumps({ jumpSmall: 5, jumpMedium: 10, jumpLarge: 60 }), [5, 10, 60]);
  assert.deepEqual(jumps({ ...settings.clean(null), jumpSmall: 3, jumpMedium: 10 }), [3, 10, 60], "chosen in this version");
});

test("a new action leaves the user's keys alone", () => {
  assert.equal(settings.clean({ keys: { mute: "E" } }).keys.overview, "");
  assert.equal(settings.clean({ keys: { mute: "M" } }).keys.overview, "E");
});

test("the loop moves from L to A, but never onto a key the user has given away", () => {
  const old = { ...settings.KEYS, loop: "L" };
  for (const name of ["reverse", "playStop", "playForward", "frameBack", "frameForward", "screenshot"]) delete old[name];
  const keysOf = (own, edition = 2) => settings.clean({ edition, keys: { ...old, ...own } }).keys;
  const moved = keysOf({});
  assert.deepEqual([moved.loop, moved.playForward, moved.reverse, moved.playStop], ["A", "L", "J", "K"], "saved by 0.2.0");
  const taken = keysOf({ mute: "A" });
  assert.deepEqual([taken.mute, taken.loop, taken.playForward], ["A", "L", ""]);
  const own = keysOf({ loop: "O", mute: "J" });
  assert.deepEqual([own.loop, own.mute, own.reverse, own.playForward], ["O", "J", "", "L"]);
  assert.equal(keysOf({ loop: "L" }, 3).loop, "L", "chosen in this version");
});

test("J and L get faster with each press", () => {
  assert.deepEqual([1, 1.25, 2, 4, 8, 16].map(logic.faster), [2, 2, 4, 8, 8, 8]);
});

test("how long a picture lasts", () => {
  const starts = (rate, list) => list.map((n) => Math.round((n / rate) * 1000) / 1000); // as in WebM
  for (const [rate, list] of [[30, [7, 8, 9, 10, 11]], [60, [100, 102, 103, 105]], [25, [1, 2, 3]], [8, [3, 4, 5]], [24000 / 1001, [10, 11, 12, 13, 14, 15]]]) {
    assert.ok(Math.abs(1 / logic.frameLength(starts(rate, list)) - rate) < 0.1, `${rate}`);
  }
  const near = (is, want) => assert.ok(Math.abs(is - want) < 0.002, `${is}, expected ${want}`);
  near(logic.frameStart(4.0005, 4.04, 1 / 25), 4);
  near(logic.frameStart(4.03, 4.12, 1 / 25), 4); // two were missed
  near(logic.frameStart(7.2, 7.233, 1 / 30), 7.2);
  near(logic.frameStart(0, 0.125, 1 / 8), 0);
  assert.equal(logic.frameLength([1]), 0);
  assert.equal(logic.frameLength([]), 0);
});

test("exact times and names of pictures", () => {
  assert.equal(logic.formatExact(83.33, "en"), "1:23.33");
  assert.equal(logic.formatExact(3600.05, "de"), "1:00:00,05");
  assert.equal(logic.pictureName('A/B: "C"? <x>|..\\ 100% \u0000\u202e', 83.5, "png"), "A B C x .. 100 1-23.50.png");
  assert.equal(logic.pictureName("../..", 0, "jpg"), "Video 0-00.00.jpg");
  assert.equal(logic.pictureName("", 1, "png"), "Video 0-01.00.png");
});

test("nonsense in the storage never gets through", () => {
  const odd = [undefined, null, 0, -1, NaN, Infinity, "", "x", "Ctrl+", "+", "a b", "<b>", "9".repeat(500), [], {}, true, { a: 1 }, [["x"]]];
  for (const one of odd) {
    settings.clean(one);
    settings.cleanSite(one);
    logic.cleanPicture(one);
    const stored = { keys: {} };
    for (const name of Object.keys(settings.TABLE)) stored[name] = one;
    for (const name of Object.keys(settings.KEYS)) stored.keys[name] = one;
    const now = settings.clean(stored);
    for (const [name, rule] of Object.entries(settings.TABLE)) {
      if (rule.kind === "number") assert.ok(now[name] >= rule.min && now[name] <= rule.max, name);
      else if (rule.kind === "flag") assert.equal(typeof now[name], "boolean");
      else assert.ok(rule.values.includes(now[name]), name);
    }
    for (const combo of Object.values(now.keys)) assert.ok(typeof combo === "string" && combo.length < 60);
    lines(stored);
    settings.clean({ keys: one });
  }
});
