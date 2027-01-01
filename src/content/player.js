// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// Talks to the player behind a video through page/bridge.js. Question and
// answer happen within one call, see there.
"use strict";

(() => {
  const MCL = (globalThis.MCL = globalThis.MCL || {});
  let count = 0;

  function ask(target, question) {
    const id = `${Date.now()}-${++count}`;
    let result = null;
    const hear = (event) => {
      try {
        const told = JSON.parse(event.detail);
        if (told.id === id) result = told.result;
      } catch {
        // not ours: a page may send what it likes
      }
    };
    window.addEventListener("mcl-tell", hear, true);
    target.dispatchEvent(new CustomEvent("mcl-ask", { bubbles: true, composed: true, detail: JSON.stringify({ ...question, id }) }));
    window.removeEventListener("mcl-tell", hear, true);
    return result;
  }

  // What the player offers: { kind, auto, current, levels } or null. The
  // answer comes from the page's world, so every value is checked.
  function levels(video) {
    const got = ask(video, { ask: "levels" });
    if (!got || !Array.isArray(got.levels)) return null;
    const list = got.levels.slice(0, 60).map((l) => ({
      id: String(l.id),
      width: Number(l.width) || 0,
      height: Number(l.height) || 0,
      bitrate: Number(l.bitrate) || 0,
      text: String(l.text || "").slice(0, 40),
    }));
    return list.length ? { kind: String(got.kind), auto: got.auto === true, current: String(got.current), levels: list } : null;
  }

  MCL.player = {
    levels,
    set: (video, id) => ask(video, { ask: "set", level: id }) === true,
    want: (height) => ask(window, { ask: "want", height }),
    volume: (video, change) => ask(video, { ask: "volume", ...change }) === true,
  };
})();
