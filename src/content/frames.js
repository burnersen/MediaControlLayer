// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// One picture on or back. No browser says how long a picture lasts. Chrome
// says which one it shows after a jump, so the next place is searched from
// there. Firefox only names the place that was asked for, so there the video
// runs silently over a few pictures once, which tells their rhythm.
"use strict";

(() => {
  const MCL = (globalThis.MCL = globalThis.MCL || {});
  const { logic, videos } = MCL;

  const known = new WeakMap(); // video -> { at, shown, length, blind }
  const BEFORE = 0.002; // s: surely still in the picture before, up to 240 per second
  const NUDGE = 0.0005; // s: a browser does nothing for a jump to the very same place
  const TINY = 1 / 65; // s: less than two pictures at 120 per second, as long as nothing is known
  const WIDER = 1.6; // per try: below 2, or a picture could be jumped over
  const USUAL = 1 / 30; // s: when nothing can be found out

  const clear = (video, id) => video.cancelVideoFrameCallback(id);

  // Goes to a place and says which picture is shown there: its start, or null.
  function show(video, time, seek) {
    return new Promise((done) => {
      let id = 0;
      const end = (shown) => {
        clearTimeout(latest);
        clear(video, id);
        video.removeEventListener("seeked", soon);
        done(shown);
      };
      const look = (_now, { mediaTime }) => {
        if (Math.abs(mediaTime - time) < 2) end(mediaTime);
        else id = video.requestVideoFrameCallback(look);
      };
      // Some browsers say nothing when the picture stays the same.
      const soon = () => {
        clearTimeout(latest);
        latest = setTimeout(end, 100, null);
      };
      let latest = setTimeout(end, 5000, null); // it may have to load
      id = video.requestVideoFrameCallback(look);
      video.addEventListener("seeked", soon, { once: true });
      if (!seek(video, time)) end(null); // something else has been pressed
    });
  }

  // --- The rhythm, by running over a few pictures

  // The page must not hear of it, it would show other buttons for a moment.
  const quiet = new WeakSet();
  videos.eachRoot((root) => {
    for (const name of ["play", "playing", "pause", "volumechange", "ended"]) {
      (root === document ? MCL.listen.bind(null, root) : root.addEventListener.bind(root))(name, (e) => quiet.has(e.target) && e.stopImmediatePropagation(), true);
    }
  });

  async function listen(video, note) {
    const { currentTime: at, muted } = video;
    const starts = [];
    quiet.add(video);
    video.muted = true;
    await new Promise((done) => {
      const began = performance.now();
      const look = (_now, { mediaTime }) => {
        if (mediaTime > at + 0.001) starts.push(mediaTime);
        if (starts.length >= 6 || (starts.length >= 3 && performance.now() - began > 400)) end();
        else id = video.requestVideoFrameCallback(look);
      };
      const end = () => {
        clearTimeout(latest);
        clear(video, id);
        done();
      };
      const latest = setTimeout(end, 1200);
      let id = video.requestVideoFrameCallback(look);
      Promise.resolve(video.play()).catch(end);
    });
    video.pause();
    video.muted = muted;
    setTimeout(() => quiet.delete(video), 60); // the events come a little later
    note.length = logic.frameLength(starts) || note.length || USUAL;
    return starts.length ? logic.frameStart(at, starts[0], note.length) : at - note.length / 2;
  }

  async function blindStep(video, direction, { start, end }, seek, note, from) {
    const shown = from + direction * note.length;
    const middle = shown + note.length / 2;
    if (middle >= end || middle <= start) {
      await show(video, from + note.length / 2, seek); // back from the running
      Object.assign(note, { at: video.currentTime, shown: from });
      return false;
    }
    await show(video, middle, seek);
    Object.assign(note, { at: video.currentTime, shown });
    return true;
  }

  // ---

  // direction: 1 or -1. Returns whether there was another picture.
  async function step(video, direction, range, seek) {
    const { start, end } = range;
    const note = known.get(video) || {};
    known.set(video, note);
    let from = note.at === video.currentTime ? note.shown : null;
    if (from !== null && note.blind) return blindStep(video, direction, range, seek, note, from);
    if (from === null) {
      const asked = video.currentTime + NUDGE;
      from = await show(video, asked, seek);
      note.blind = from !== null && Math.abs(from - asked) < 0.0001;
      if (note.blind) return blindStep(video, direction, range, seek, note, await listen(video, note));
      if (from === null) from = video.currentTime;
    }
    const first = note.length ? note.length * 1.25 : TINY;
    for (let i = 0; i < 12; i++) {
      // A little into the next picture, or just before this one.
      const far = first * WIDER ** i;
      const time = direction > 0 ? from + far : from - (i ? far / WIDER : BEFORE);
      if (time >= end || time < start - BEFORE) break;
      const shown = await show(video, Math.max(start, time), seek);
      if (shown === null || (direction > 0 ? shown <= from + 0.001 : shown >= from - 0.001)) continue;
      note.length = Math.min(note.length || Infinity, Math.abs(shown - from));
      Object.assign(note, { at: video.currentTime, shown });
      return true;
    }
    return false;
  }

  MCL.frames = { step };
})();
