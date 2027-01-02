// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// Finds the videos of a page, also in hidden parts (shadow roots), and says
// which one is meant when a key is pressed.
"use strict";

(() => {
  const MCL = (globalThis.MCL = globalThis.MCL || {});
  const { logic } = MCL;

  const roots = new Set([document]); // the page and every hidden part found
  const notes = new WeakMap(); // video -> what the extension knows about it
  const newRoot = new Set(); // called with every root, also later ones

  const noteOf = (video) => {
    let note = notes.get(video);
    if (!note) notes.set(video, (note = { touched: 0, left: false }));
    return note;
  };

  function hiddenPart(element) {
    if (element.shadowRoot) return element.shadowRoot;
    try {
      // Closed ones only open up for extensions: Firefox and Chrome differ.
      if ("openOrClosedShadowRoot" in element) return element.openOrClosedShadowRoot;
      return globalThis.chrome?.dom?.openOrClosedShadowRoot?.(element) || null;
    } catch {
      return null; // elements that cannot have one
    }
  }

  function addRoot(root) {
    if (!root || roots.has(root)) return;
    roots.add(root);
    for (const call of newRoot) call(root);
    scan(root);
  }

  // Looks at every element once. Only own elements ("x-player") and a few
  // plain ones can have a hidden part, which keeps this fast on large pages.
  function scan(root) {
    for (const element of root.querySelectorAll("*")) {
      if (element.localName.includes("-") || /^(div|span|section|article|main|aside|body)$/.test(element.localName)) addRoot(hiddenPart(element));
    }
  }

  MCL.listen(window, "mcl-shadow", (e) => {
    e.stopImmediatePropagation();
    addRoot(hiddenPart(e.composedPath()[0]));
  }, true);

  function all() {
    const found = [];
    for (const root of roots) {
      if (root !== document && !root.host.isConnected) {
        roots.delete(root);
        continue;
      }
      found.push(...root.querySelectorAll("video"));
    }
    return found;
  }

  // The area the player fills: the video, or the box around it when the video
  // is letterboxed in there (YouTube sizes the video to the picture).
  const NEAR = 3; // px, players round their sizes
  function playerBox(video) {
    const note = noteOf(video);
    // A turned or zoomed video has lost its own place; picture.js knows it.
    if (note.frame) return { box: note.box, rect: note.frame() };
    const full = document.fullscreenElement;
    let box = video;
    let rect = video.getBoundingClientRect();
    for (let up = parentOf(video); up && up !== document.body && up !== document.documentElement; up = parentOf(up)) {
      const r = up.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const sameWidth = Math.abs(r.width - rect.width) <= NEAR;
      const sameHeight = Math.abs(r.height - rect.height) <= NEAR;
      const centred = Math.abs(r.left + r.right - rect.left - rect.right) <= NEAR * 2 && Math.abs(r.top + r.bottom - rect.top - rect.bottom) <= NEAR * 2;
      const fits = r.width <= innerWidth + NEAR && r.height <= innerHeight + NEAR;
      if (!centred || !fits || !(sameWidth || sameHeight)) {
        if (up === full || (full && full.contains(up))) continue;
        break;
      }
      box = up;
      rect = r;
      if (up === full) break;
    }
    return { box, rect };
  }

  const parentOf = (node) => node.parentElement || (node.getRootNode() instanceof ShadowRoot ? node.getRootNode().host : null);

  const isFullscreen = (video) => {
    for (let root = document; root; ) {
      const full = root.fullscreenElement;
      if (!full) return false;
      if (full === video || full.contains(video)) return true;
      root = hiddenPart(full);
    }
    return false;
  };

  const insideView = (r) => {
    const w = Math.min(r.right, innerWidth) - Math.max(r.left, 0);
    const h = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
    return w > 0 && h > 0 ? w * h : 0;
  };

  const SMALLEST = [120, 68]; // px: below that it is an icon or a hidden player
  function describe(video) {
    const note = noteOf(video);
    const r = note.frame ? note.frame() : video.getBoundingClientRect();
    const area = r.width * r.height;
    const shown = area > 0 && r.width >= SMALLEST[0] && r.height >= SMALLEST[1] && getComputedStyle(video).visibility !== "hidden";
    const inView = shown ? insideView(r) : 0;
    return {
      video,
      fullscreen: isFullscreen(video),
      touched: note.touched,
      left: note.left,
      muted: video.muted || video.volume === 0,
      loop: video.loop,
      controls: video.controls,
      playing: !video.paused && !video.ended,
      visible: shown ? inView / area : 0,
      share: inView / Math.max(1, innerWidth * innerHeight),
    };
  }

  // The video a key is meant for, or null.
  function pick() {
    let best = null;
    for (const video of all()) {
      if (video.readyState === 0 && !video.currentSrc) continue;
      const v = describe(video);
      if (logic.isDecoration(v) || !logic.isUsed(v)) continue;
      v.score = logic.score(v);
      if (!best || v.score > best.score || (v.score === best.score && v.touched > best.touched)) best = v;
    }
    return best;
  }

  function touch(video) {
    const note = noteOf(video);
    note.touched = Date.now();
    note.left = false;
  }

  // Is this point in the player? The controls may sit a little below it.
  const CONTROLS = 64; // px
  function at(x, y) {
    for (const video of all()) {
      const { rect } = playerBox(video);
      if (rect.width >= SMALLEST[0] && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom + CONTROLS) return video;
    }
    return null;
  }

  function inPlayer(element, video) {
    const r = element.getBoundingClientRect();
    const { rect } = playerBox(video);
    const x = (r.left + r.right) / 2;
    const y = (r.top + r.bottom) / 2;
    return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom + CONTROLS;
  }

  // A click on the player says "this one", a click elsewhere gives the arrow
  // keys back to the page.
  MCL.listen(window, "pointerdown", (e) => {
    if (!e.isTrusted) return;
    if (MCL.ui && MCL.ui.owns(e)) return;
    const hit = at(e.clientX, e.clientY);
    if (hit) touch(hit);
    for (const video of all()) if (video !== hit) noteOf(video).left = true;
  }, true);

  // Firefox keeps clicks on the browser's own controls to itself. The video
  // gets the focus then, which says the same.
  MCL.listen(window, "focusin", (e) => {
    const video = e.composedPath()[0];
    if (!(video instanceof HTMLVideoElement)) return;
    for (const other of all()) if (other !== video) noteOf(other).left = true;
    touch(video);
  }, true);

  function start() {
    scan(document);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
  MCL.onRewritten.push(() => document.addEventListener("DOMContentLoaded", start, { once: true }));

  // call(root) for the page and every hidden part, now and later: media
  // events do not leave a hidden part, so they have to be heard inside.
  function eachRoot(call) {
    newRoot.add(call);
    for (const root of roots) call(root);
  }

  MCL.videos = { all, pick, describe, noteOf, touch, at, inPlayer, playerBox, isFullscreen, hiddenPart, eachRoot };
})();
