// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// Plays a video backwards. No browser can do that, and jumping back picture by
// picture is slow, because every jump starts at the last full picture of the
// file. So the video runs forwards, silent and fast, through a short part
// before the place that is shown. Its pictures are kept and shown in reverse
// on a canvas over the video, while the part before that is fetched. This also
// makes the player load what lies before.
//
// Where that is not possible (copy protection) it jumps.
"use strict";

(() => {
  const MCL = (globalThis.MCL = globalThis.MCL || {});
  const { logic, videos } = MCL;

  const WIDTH = 960; // px of a kept picture: 2 MB each
  const PART = 75; // pictures of one part at most, there are two at a time
  const SHOWN = 30; // pictures per second
  const TELL = 500; // ms between two messages of the time
  const STUCK = 2500; // ms without a picture although the video could play

  const runs = new WeakMap(); // video -> what is going on, see start()

  // --- The canvas over the video

  const COPIED = ["filter", "translate", "rotate", "scale", "transform", "transform-origin", "clip-path", "object-position", "z-index", "border-radius"];
  function place(run) {
    const { video, canvas } = run;
    // A video that fills the screen itself hides everything beside it, so the
    // canvas goes into the top layer there.
    const alone = video.getRootNode().fullscreenElement === video;
    const style = getComputedStyle(video);
    const css = {
      all: "initial", display: "block", "pointer-events": "none", margin: "0", "box-sizing": "border-box", background: "transparent",
      "object-fit": style.objectFit === "fill" ? "fill" : style.objectFit,
      ...Object.fromEntries(COPIED.map((name) => [name, style.getPropertyValue(name)])),
      ...(alone
        ? { position: "fixed", inset: "0", width: "100%", height: "100%", "max-width": "none", "max-height": "none", border: "0", padding: "0" }
        : { position: "absolute", left: `${video.offsetLeft}px`, top: `${video.offsetTop}px`, width: `${video.offsetWidth}px`, height: `${video.offsetHeight}px` }),
    };
    for (const [name, value] of Object.entries(css)) canvas.style.setProperty(name, value, "important");
    if (alone) {
      canvas.setAttribute("popover", "manual");
      if (canvas.parentNode !== document.body) document.body.append(canvas);
      if (!canvas.matches(":popover-open")) canvas.showPopover();
    } else {
      if (canvas.hasAttribute("popover")) canvas.removeAttribute("popover");
      if (video.nextSibling !== canvas) video.after(canvas);
    }
  }

  function picture(run) {
    const canvas = run.spare.pop();
    if (canvas) return canvas;
    const made = document.createElement("canvas");
    made.width = run.canvas.width;
    made.height = run.canvas.height;
    return made;
  }

  // Given back at once: waiting for the browser to tidy up could take long.
  const empty = (canvas) => (canvas.width = canvas.height = 0);

  // --- Fetching a part

  function fetchPart(run) {
    const { video, speed } = run;
    // The slower the last one came, the longer the next, so it lasts.
    const seconds = run.took ? logic.clamp((run.took / 1000) * 1.5, 0.8, PART / SHOWN) : 0.4;
    const to = run.bottom;
    const part = (run.part = { from: Math.max(run.start, to - seconds * speed), to, frames: [], began: performance.now(), heard: performance.now() });
    const mine = () => runs.get(video) === run && run.part === part;
    const look = (_now, { mediaTime }) => {
      if (!mine()) return;
      part.heard = performance.now();
      if (mediaTime >= to - 0.001) {
        finishPart(run);
        return;
      }
      const last = part.frames.at(-1);
      if (mediaTime >= part.from - 0.1 && (!last || mediaTime - last.time > (speed / SHOWN) * 0.9)) {
        const image = picture(run);
        image.getContext("2d", { alpha: false }).drawImage(video, 0, 0, image.width, image.height);
        part.frames.push({ time: mediaTime, image });
      }
      video.requestVideoFrameCallback(look);
    };
    video.addEventListener("seeked", () => mine() && video.requestVideoFrameCallback(look), { once: true });
    video.currentTime = part.from;
    video.playbackRate = logic.clamp(speed * 2, 2, 16);
    if (video.paused) Promise.resolve(video.play()).catch(() => mine() && jumpInstead(run));
  }

  function finishPart(run) {
    const { part } = run;
    run.part = null;
    run.video.playbackRate = 0; // waits without a "pause" the page would hear
    run.bottom = part.from;
    run.took = performance.now() - part.began;
    run.frames.unshift(...part.frames);
    run.misses = part.frames.length ? 0 : run.misses + 1;
    if (run.misses > 2) jumpInstead(run);
  }

  function jumpInstead(run) {
    run.jumps = true;
    run.part = null;
    run.video.playbackRate = run.before.rate || 1;
    run.video.pause();
    for (const { image } of run.frames) empty(image);
    run.frames = [];
  }

  // --- Showing

  function tick(run, now) {
    if (runs.get(run.video) !== run) return;
    const passed = Math.min(0.25, (now - run.last) / 1000);
    run.last = now;
    try {
      if (run.jumps) showByJump(run, passed, now);
      else showKept(run, passed, now);
    } catch (error) {
      console.warn("MediaControlLayer:", error);
      stop(run.video);
      return;
    }
    if (now - run.told > TELL) {
      run.told = now;
      run.tell(run.time, run.speed);
    }
    if (run.time <= run.start + 0.001) {
      stop(run.video);
      run.atStart();
      return;
    }
    requestAnimationFrame((next) => tick(run, next));
  }

  function showKept(run, passed, now) {
    const { video, frames, part } = run;
    if (part && !video.seeking) {
      // At the very end of a film nothing comes after the part.
      if (video.ended || video.currentTime > part.to + 0.3) finishPart(run);
      else if (video.readyState >= 3 && now - part.heard > STUCK) return jumpInstead(run);
    } else if (part) part.heard = now;
    if (frames.length) {
      const end = run.bottom <= run.start && !run.part;
      run.time = Math.max(run.time - passed * run.speed, frames[0].time);
      while (frames.length > 1 && frames.at(-1).time > run.time) run.spare.push(frames.pop().image);
      const shown = frames.at(-1);
      if (shown !== run.shown) {
        run.shown = shown;
        run.pen.drawImage(shown.image, 0, 0);
        if (!run.canvas.isConnected || run.canvas.style.display === "none") place(run);
      }
      if (end && frames.length === 1) run.time = run.start;
    } else if (run.bottom <= run.start && !run.part) run.time = run.start;
    if (!run.part && run.bottom > run.start && frames.length < PART) fetchPart(run);
    return undefined;
  }

  function showByJump(run, passed, now) {
    const { video } = run;
    if (!video.seeking) run.jumped = now;
    if (now - run.jumped > 500) return; // it is loading
    run.time = Math.max(run.start, run.time - passed * run.speed);
    if (!video.seeking) video.currentTime = run.time;
  }

  // --- From outside

  // tell(time, speed): now and then while it runs. leave(time): it ends, for
  // whatever reason. atStart(): because it has come to the start of the video.
  function start(video, speed, { from = 0, tell, leave, atStart }) {
    const old = runs.get(video);
    if (old) {
      old.speed = speed;
      tell(old.time, speed);
      return;
    }
    const now = performance.now();
    const scale = Math.min(1, WIDTH / (video.videoWidth || WIDTH));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round((video.videoWidth || WIDTH) * scale);
    canvas.height = Math.round((video.videoHeight || 540) * scale);
    canvas.style.setProperty("display", "none");
    const run = {
      video, speed, start: from, tell, leave, atStart, canvas, pen: canvas.getContext("2d", { alpha: false }),
      time: video.currentTime, bottom: video.currentTime, frames: [], spare: [], part: null, took: 0, misses: 0, shown: null,
      last: now, told: now, jumped: now, jumps: false, playing: !video.paused && !video.ended, before: { muted: video.muted, rate: video.playbackRate },
    };
    runs.set(video, run);
    video.muted = true;
    if (video.mediaKeys || !video.videoWidth || typeof video.requestVideoFrameCallback !== "function") jumpInstead(run);
    else fetchPart(run);
    tell(run.time, speed);
    requestAnimationFrame((next) => tick(run, next));
  }

  // Ends at the picture that is shown. play: goes on forwards from there.
  function stop(video, { play = false, stay = true } = {}) {
    const run = runs.get(video);
    if (!run) return;
    runs.delete(video);
    run.leave(run.time);
    if (!play) video.pause();
    const clear = () => {
      run.canvas.remove();
      for (const canvas of [run.canvas, ...run.spare, ...run.frames.map((f) => f.image), ...(run.part ? run.part.frames.map((f) => f.image) : [])]) empty(canvas);
    };
    if (stay) {
      // The canvas stays until the video itself shows the same picture.
      let waits = setTimeout(clear, 2000);
      video.addEventListener("seeked", () => {
        clearTimeout(waits);
        waits = setTimeout(clear, 80);
      }, { once: true });
      video.currentTime = run.time;
    } else clear();
    video.playbackRate = run.before.rate || 1;
    video.muted = run.before.muted;
    if (play && video.paused) Promise.resolve(video.play()).catch(() => {});
  }

  // The page must not take the silent fast run for a wish of the user: it
  // would store the volume and the speed, or start the next film at the end.
  const heard = {
    volumechange: (e) => e.stopImmediatePropagation(),
    ratechange: (e) => e.stopImmediatePropagation(),
    ended: (e) => e.stopImmediatePropagation(),
    pause(_e, run) {
      const { video } = run;
      // From before it began, or from the end of the film: it goes on.
      if (run.jumps || !video.paused || video.ended) return;
      stop(video); // a click on the page's own button
    },
    play: (_e, run) => run.jumps && !run.video.paused && stop(run.video, { play: true }),
    loadstart: (_e, run) => stop(run.video, { stay: false }),
  };
  videos.eachRoot((root) => {
    for (const [name, react] of Object.entries(heard)) {
      (root === document ? MCL.listen.bind(null, root) : root.addEventListener.bind(root))(name, (e) => {
        const run = e.target instanceof HTMLVideoElement && runs.get(e.target);
        if (run) react(e, run);
      }, true);
    }
  });

  function replace() {
    for (const video of videos.all()) {
      const run = runs.get(video);
      if (run && run.shown) place(run);
    }
  }
  MCL.listen(document, "fullscreenchange", () => requestAnimationFrame(replace));
  MCL.listen(window, "resize", replace);

  // speed and time of a video that runs backwards, otherwise null
  const of = (video) => {
    const run = runs.get(video);
    return run ? { speed: run.speed, time: run.time, playing: run.playing, jumps: run.jumps } : null;
  };

  MCL.reverse = { start, stop, of, replace };
})();
