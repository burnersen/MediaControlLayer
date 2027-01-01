// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { playlist, logic } = require("./load.js")("shared/logic.js", "page/playlist.js");
const plain = (value) => JSON.parse(JSON.stringify(value));
const media = (name) => fs.readFileSync(path.join(__dirname, "site", "media", name), "utf8");
const want = (height) => (levels) => logic.pickLevel(levels, height);
const heights = (text) => plain(playlist.levelsOf(text)).map((l) => l.height);

for (const [name, kind] of [["master.m3u8", "hls"], ["stream.mpd", "dash"]]) {
  test(`${kind}: reads the qualities and leaves one`, () => {
    const text = media(name);
    assert.equal(playlist.kindOf(text), kind);
    assert.deepEqual(heights(text), [720, 360, 180]);
    const cut = playlist.trim(text, want(480));
    assert.deepEqual(heights(cut), [360]);
    assert.equal(playlist.trim(text, want("auto")), text, "nothing wanted, nothing changed");
  });
}

test("the sound stays", () => {
  assert.match(playlist.trim(media("master.m3u8"), want(720)), /TYPE=AUDIO.*media_3\.m3u8/);
  const cut = playlist.trim(media("stream.mpd"), want(720));
  assert.match(cut, /stream-stream3\.mp4/);
  assert.equal((cut.match(/<Representation/g) || []).length, 2);
  const soundOnly = "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=64000,CODECS=\"mp4a.40.2\"\na.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=900000,RESOLUTION=640x360\nb.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=3000000,RESOLUTION=1280x720\nc.m3u8\n";
  assert.equal(playlist.trim(soundOnly, want(720)).match(/\w\.m3u8/g).join(), "a.m3u8,c.m3u8");
});

test("other texts are not touched", () => {
  for (const text of ["", "{}", "<html></html>", "#EXTM3U\n#EXTINF:4,\na.ts\n", "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\na.m3u8\n"]) assert.equal(playlist.trim(text, want(720)), text);
});

test("Windows line ends and comments between the lines", () => {
  const text = "#EXTM3U\r\n#EXT-X-STREAM-INF:BANDWIDTH=1,RESOLUTION=640x360\r\n#note\r\na.m3u8\r\n#EXT-X-STREAM-INF:BANDWIDTH=2,RESOLUTION=1280x720\r\nb.m3u8\r\n";
  assert.equal(playlist.trim(text, want(360)).includes("b.m3u8"), false);
  assert.equal(playlist.trim(text, want(360)).includes("a.m3u8"), true);
});
