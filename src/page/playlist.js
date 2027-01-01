// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// Reads and trims the lists of qualities that streams are made of (HLS master
// playlists and DASH manifests). When a player gives no way to choose, it
// gets a list that only holds the wanted quality: then it has no choice.
// Covered by tests/playlist_check.js.
"use strict";

(() => {
  const MCL = (globalThis.MCL = globalThis.MCL || {});

  const isHls = (text) => text.startsWith("#EXTM3U") && text.includes("#EXT-X-STREAM-INF");
  const isDash = (text) => /^[^<]{0,5}(<\?xml[^>]*>\s*)?(<!--[\s\S]{0,2000}?-->\s*)*<MPD[\s>]/.test(text.slice(0, 4000));
  const kindOf = (text) => (typeof text !== "string" ? "" : isHls(text) ? "hls" : isDash(text) ? "dash" : "");

  const attribute = (line, name) => {
    const hit = new RegExp(`(?:^|[:,\\s])${name}=("[^"]*"|[^,\\s>]*)`).exec(line);
    return hit ? hit[1].replace(/^"|"$/g, "") : "";
  };

  function hlsLevels(text) {
    return text
      .split(/\r?\n/)
      .filter((line) => line.startsWith("#EXT-X-STREAM-INF"))
      .map((line) => {
        const [width, height] = attribute(line, "RESOLUTION").split("x").map(Number);
        return { width: width || 0, height: height || 0, bitrate: Number(attribute(line, "BANDWIDTH")) || 0 };
      });
  }

  // Keeps the variants that pass keep(level), everything else in the list
  // (sound, subtitles, comments) stays as it was.
  function trimHls(text, keep) {
    const lines = text.split(/\r?\n/);
    const levels = hlsLevels(text);
    const out = [];
    let index = 0;
    let dropNext = false;
    for (const line of lines) {
      if (line.startsWith("#EXT-X-STREAM-INF")) {
        dropNext = !keep(levels[index++]);
        if (!dropNext) out.push(line);
      } else if (line && !line.startsWith("#")) {
        if (!dropNext) out.push(line);
        dropNext = false;
      } else {
        out.push(line);
      }
    }
    return out.join("\n");
  }

  const REPRESENTATION = /<Representation\b(?:[^>"']|"[^"]*"|'[^']*')*?(?:\/>|>[\s\S]*?<\/Representation>)/g;
  const openTag = (text) => /^<[^>]*>/.exec(text)[0].replace(/'/g, '"');

  function dashLevels(text) {
    return [...text.matchAll(REPRESENTATION)]
      .map(([part]) => {
        const tag = openTag(part);
        return { width: Number(attribute(tag, "width")) || 0, height: Number(attribute(tag, "height")) || 0, bitrate: Number(attribute(tag, "bandwidth")) || 0 };
      })
      .filter((level) => level.height > 0);
  }

  function trimDash(text, keep) {
    return text.replace(REPRESENTATION, (part) => {
      const tag = openTag(part);
      const level = { width: Number(attribute(tag, "width")) || 0, height: Number(attribute(tag, "height")) || 0 };
      return !level.height || keep(level) ? part : "";
    });
  }

  const levelsOf = (text) => (kindOf(text) === "hls" ? hlsLevels(text) : kindOf(text) === "dash" ? dashLevels(text) : []);

  // choose(levels) returns the wanted level or null. Without a wanted one, and
  // whenever anything looks odd, the text comes back unchanged.
  function trim(text, choose) {
    const kind = kindOf(text);
    if (!kind) return text;
    const levels = levelsOf(text);
    const wanted = choose(levels);
    if (!wanted || !wanted.height) return text;
    const keep = (level) => level.height === wanted.height;
    // A variant without a size is often sound only: kept, or the sound is gone.
    const cut = kind === "hls" ? trimHls(text, (level) => keep(level) || (!level.height && level.bitrate > 0 && level.bitrate < 400000)) : trimDash(text, keep);
    return levelsOf(cut).some(keep) ? cut : text;
  }

  MCL.playlist = { kindOf, levelsOf, trim };
})();
