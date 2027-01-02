// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// The part that listens: keys, wheel and what the video itself reports. Runs
// in every frame of a page. Each frame looks after its own videos; a frame
// without one passes a key on to the frame that has one.
"use strict";

(() => {
  const MCL = globalThis.MCL;
  if (!(document instanceof HTMLDocument) && !(document instanceof XMLDocument && document.documentElement?.localName === "html")) return;
  const { logic, videos, player, picture, ui, keys, reverse, frames, screenshot } = MCL;
  const api = globalThis.browser ?? globalThis.chrome;

  let settings = MCL.settings.clean(null);
  let site = {}; // what is remembered for the site of this tab
  let here = { host: "", url: "", frameId: -1, private: false }; // told by the background
  let started = false; // no key is taken before the settings are known
  let actionOf = new Map();
  let text = (key, ...args) => MCL.i18n.text("en", key, ...args);
  let language = "en";
  const others = new Map(); // frameId -> what another frame says about its video

  const isTop = window === window.top;
  const isOn = () => started && !site.off;

  // Netflix stops with an error when its video is moved from outside. Its own
  // arrow keys keep working there.
  const NO_JUMPS = /(^|\.)netflix\.com$/;
  const JUMPS = /^(back|forward|undoJump|percent|loop|reverse|frame)/;
  // Here arrow up and down change to the next clip, which is the point of them.
  const clipFeed = () => /(^|\.)tiktok\.com$/.test(here.host) || /(^|\.)youtube\.com\/shorts\//.test(location.host + location.pathname);

  // After an update of the extension the old script stays in open pages and
  // has nobody to talk to. It then has to let go of the keys.
  function send(message) {
    if (!api.runtime?.id) {
      started = false;
      return Promise.resolve(null);
    }
    return Promise.resolve(api.runtime.sendMessage(message)).catch(() => null);
  }

  // --- State per video ------------------------------------------------------------

  const states = new WeakMap();
  const fresh = () => ({ jumps: [], lastTime: 0, ownSeek: 0, loop: null, speed: null, speedTries: 0, began: 0, hold: null, autoPaused: false, resumed: false, saved: 0, qualityTries: 0, lastJump: null, shuttle: null, steps: 0, stepping: null });
  const stateOf = (video) => {
    let state = states.get(video);
    if (!state) states.set(video, (state = fresh()));
    return state;
  };

  const range = (video) => {
    if (Number.isFinite(video.duration)) return { start: 0, end: video.duration, live: false };
    const { seekable } = video;
    return seekable.length ? { start: seekable.start(0), end: seekable.end(seekable.length - 1), live: true } : { start: 0, end: 0, live: true };
  };

  // What is shown must never stop what a key does. So an odd page costs the
  // message at most, and the reason is in the console.
  function safely(work) {
    try {
      return work();
    } catch (error) {
      console.warn("MediaControlLayer:", error);
      return undefined;
    }
  }
  const say = (video, main, options) => settings.osd && safely(() => ui.say(video, main, options));
  // The bar with the time left of it and the length on the right.
  const progress = (video, time) => {
    const { start, end, live } = range(video);
    if (live || !(end > start)) return { below: timeLine(video, time) };
    return { part: (time - start) / (end - start), ends: [logic.formatTime(time), logic.formatTime(video.duration)] };
  };
  const timeLine = (video, time) => {
    const { live } = range(video);
    return live ? text("live") : `${logic.formatTime(time)} / ${logic.formatTime(video.duration)}`;
  };
  const speedText = (speed) => `${logic.formatNumber(speed, language, 2)}×`;

  // --- Actions ------------------------------------------------------------------------

  const SAME_JUMP = 900; // ms: several presses in a row count as one jump
  function seek(video, target) {
    const state = stateOf(video);
    state.ownSeek = Date.now();
    video.currentTime = target;
    state.lastTime = target;
    return true;
  }

  function remember(state, from, kind) {
    const now = Date.now();
    if (!(state.lastJump && state.lastJump.kind === kind && now - state.lastJump.at < SAME_JUMP)) {
      state.jumps.push(from);
      if (state.jumps.length > 50) state.jumps.shift();
    }
    state.lastJump = { kind, at: now };
  }

  function jump(video, delta) {
    const { start, end } = range(video);
    const from = video.currentTime;
    const target = logic.jumpTarget(from, delta, start, end);
    remember(stateOf(video), from, Math.sign(delta));
    seek(video, target);
    const size = logic.formatNumber(Math.abs(delta), language, 1);
    say(video, `${delta < 0 ? "−" : "+"}${size} s`, { icon: delta < 0 ? "back" : "forward", ...progress(video, target) });
  }

  function percent(video, tenth) {
    const { start, end } = range(video);
    if (!(end > start)) return;
    remember(stateOf(video), video.currentTime, "percent");
    const target = start + ((end - start) * tenth) / 10;
    seek(video, target);
    say(video, `${tenth * 10} %`, progress(video, target));
  }

  function undoJump(video) {
    const state = stateOf(video);
    const target = state.jumps.pop();
    state.lastJump = null;
    if (target === undefined) return say(video, text("undo_none"));
    seek(video, target);
    return say(video, text("undo_done"), { icon: "undo", ...progress(video, target) });
  }

  function volume(video, delta) {
    const before = video.muted ? 0 : video.volume;
    const next = logic.clamp(Math.round((before + delta / 100) * 100) / 100, 0, 1);
    // The player first: a page that keeps its own volume has to know.
    player.volume(video, { volume: next, muted: next === 0 ? undefined : false });
    video.volume = next;
    if (next > 0) video.muted = false;
    say(video, text("volume", Math.round(next * 100)), { icon: next > 0 ? "sound" : "muted", part: next });
  }

  function mute(video) {
    const muted = !video.muted;
    player.volume(video, { muted });
    video.muted = muted;
    if (!muted && video.volume === 0) video.volume = 0.5;
    say(video, muted ? text("muted") : text("volume", Math.round(video.volume * 100)), { icon: muted ? "muted" : "sound", part: muted ? 0 : video.volume });
  }

  function playPause(video) {
    stateOf(video).autoPaused = false;
    endShuttle(video);
    if (video.paused || video.ended) {
      Promise.resolve(video.play()).catch(() => say(video, text("play_refused"), { time: 3000 }));
      say(video, text("playing"), { icon: "play", ...progress(video, video.currentTime) });
    } else {
      video.pause();
      say(video, text("paused"), { icon: "pause", ...progress(video, video.currentTime) });
    }
  }

  // --- Backwards, stop, forwards (J, K, L)

  // Speeds that come from pressing L again are only for now: pausing ends them.
  function endShuttle(video) {
    const state = stateOf(video);
    if (state.shuttle === null) return;
    const speed = state.shuttle;
    state.shuttle = null;
    setSpeed(video, speed, { keep: false, quiet: true });
  }

  function playForward(video) {
    const state = stateOf(video);
    state.autoPaused = false;
    if (video.paused || video.ended) {
      endShuttle(video);
      Promise.resolve(video.play()).catch(() => say(video, text("play_refused"), { time: 3000 }));
      say(video, speedText(video.playbackRate), { icon: "play", ...progress(video, video.currentTime) });
      return;
    }
    const before = state.shuttle ?? video.playbackRate;
    setSpeed(video, logic.faster(video.playbackRate), { keep: false, quiet: true });
    state.shuttle = before;
    say(video, speedText(video.playbackRate), { icon: "forward", ...progress(video, video.currentTime) });
  }

  function playReverse(video) {
    const state = stateOf(video);
    const now = reverse.of(video);
    state.autoPaused = false;
    if (!now) {
      endShuttle(video);
      remember(state, video.currentTime, "reverse");
    }
    reverse.start(video, now ? logic.faster(now.speed) : 1, {
      from: range(video).start,
      tell: (time, speed) => !ui.isOpen() && say(video, speedText(speed), { icon: "back", ...progress(video, time) }),
      leave: (time) => Object.assign(state, { ownSeek: Date.now(), lastTime: time }),
      atStart: () => say(video, text("paused"), { icon: "pause", ...progress(video, range(video).start) }),
    });
  }

  function playStop(video, backwards) {
    if (backwards) say(video, text("paused"), { icon: "pause", ...progress(video, video.currentTime) });
    else playPause(video);
  }

  // --- Picture by picture

  async function frameStep(video, direction, repeat) {
    const state = stateOf(video);
    // Every press counts, a held key only as fast as the video can follow.
    if (state.stepping) {
      if (!repeat) state.steps += direction;
      return;
    }
    const mine = (state.stepping = {});
    const go = () => state.stepping === mine;
    state.steps = direction;
    try {
      if (!video.paused) await new Promise((done) => {
        video.addEventListener("pause", done, { once: true }); // the page has to hear it
        setTimeout(done, 300);
        video.pause();
      });
      if (go()) endShuttle(video);
      while (go() && state.steps !== 0 && video.paused) {
        const way = Math.sign(state.steps);
        state.steps -= way;
        const moved = await frames.step(video, way, range(video), (v, time) => go() && seek(v, time));
        if (!go()) return;
        const time = video.currentTime;
        const { part } = progress(video, time);
        say(video, moved ? text("frame_step", way < 0 ? "−1" : "+1") : text("frame_none"), {
          icon: way < 0 ? "back" : "forward", ...progress(video, time),
          ...(part === undefined ? {} : { ends: [logic.formatExact(time, language), logic.formatTime(video.duration)] }),
        });
      }
    } finally {
      if (go()) state.stepping = null;
    }
  }

  // --- The picture as a file

  async function shoot(video) {
    const time = video.currentTime;
    // After playing backwards the video first has to show that place again.
    if (video.seeking) await new Promise((done) => {
      video.addEventListener("seeked", done, { once: true });
      setTimeout(done, 3000);
    });
    const shot = await screenshot.take(video, time, { jpg: settings.shotFormat === "jpg", quality: settings.shotQuality / 100 }, async () => {
      ui.hide(); // our own message does not belong into the picture
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      return send({ type: "visible" });
    }).catch(() => "none");
    if (typeof shot === "string") return say(video, text(`shot_${shot}`), { time: 3000 });
    const size = `${shot.width} × ${shot.height}`;
    return say(video, text("shot_saved"), { icon: "camera", below: shot.full ? size : text("shot_visible", size), time: shot.full ? 2000 : 4000 });
  }

  const FULLSCREEN_BUTTONS = [
    ".ytp-fullscreen-button", ".vjs-fullscreen-control", ".jw-icon-fullscreen", "[data-plyr=fullscreen]", ".shaka-fullscreen-button", "media-fullscreen-button",
    "button[class*=fullscreen i]", "[role=button][class*=fullscreen i]", "button[aria-label*=fullscreen i]", "button[aria-label*='full screen' i]", "button[aria-label*=vollbild i]",
    "button[title*=fullscreen i]", "button[title*=vollbild i]", "[data-a-target=player-fullscreen-button]",
  ].join(",");

  // The player's own button first, so its controls come along. Without one
  // the box around the video, or the video itself.
  function fullscreen(video) {
    if (document.fullscreenElement) return document.exitFullscreen().catch(() => {});
    const { box } = videos.playerBox(video);
    const before = document.fullscreenElement;
    let scope = box.parentElement || box;
    let own = null;
    for (let i = 0; i < 4 && scope && !own; i++, scope = scope.parentElement) {
      own = [...scope.querySelectorAll(FULLSCREEN_BUTTONS)].find((b) => videos.inPlayer(b, video)) || null;
    }
    if (own) own.click();
    const plain = () => {
      if (document.fullscreenElement !== before) return;
      const target = box === video && video.parentElement && !video.controls && video.parentElement.childElementCount > 1 && sameSize(video.parentElement, video) ? video.parentElement : box;
      target.requestFullscreen().catch(() => say(video, text("fullscreen_refused"), { time: 3000 }));
    };
    // The key press only allows fullscreen for a moment, so do not wait long.
    if (own) setTimeout(plain, 400);
    else plain();
    return undefined;
  }
  const sameSize = (a, b) => Math.abs(a.clientWidth - b.clientWidth) < 4 && Math.abs(a.clientHeight - b.clientHeight) < 4;

  // --- Speed

  function setSpeed(video, speed, { keep = true, quiet = false } = {}) {
    const state = stateOf(video);
    leaveReverse(video); // also from the panel
    state.shuttle = null;
    const next = logic.roundSpeed(speed);
    state.speed = next;
    state.speedTries = 0;
    try {
      video.playbackRate = next;
    } catch {
      return; // a browser may refuse very high values
    }
    if (keep && settings.rememberSpeed) saveSite({ speed: next === 1 ? null : next });
    if (!quiet) say(video, speedText(next), { icon: "speed" });
  }
  // The same key again goes back to normal.
  const anchor = (video, speed) => setSpeed(video, Math.abs(video.playbackRate - speed) < 0.001 ? 1 : speed);

  function hold(video, on) {
    const state = stateOf(video);
    if (on && state.hold === null) {
      state.hold = video.playbackRate;
      video.playbackRate = settings.speedHold;
      say(video, speedText(settings.speedHold), { icon: "forward", time: 600000 });
    } else if (!on && state.hold !== null) {
      video.playbackRate = state.hold;
      say(video, speedText(state.hold), { icon: "speed", time: 600 });
      state.hold = null;
    }
  }

  // --- A to B

  function loop(video) {
    const state = stateOf(video);
    const now = video.currentTime;
    if (!state.loop) {
      state.loop = { a: now, b: null };
      return say(video, text("loop_a"), { icon: "loop", below: logic.formatTime(now), time: 2000 });
    }
    if (state.loop.b === null) {
      if (now - state.loop.a < 0.2) {
        state.loop = null;
        return say(video, text("loop_off"));
      }
      state.loop.b = now;
      runLoop(video, state);
      return say(video, text("loop_on"), { icon: "loop", below: `${logic.formatTime(state.loop.a)} ⇄ ${logic.formatTime(now)}`, time: 2000 });
    }
    state.loop = null;
    return say(video, text("loop_off"));
  }

  function runLoop(video, state) {
    const mine = state.loop;
    seek(video, mine.a);
    // "timeupdate" comes only four times a second, too rough for short loops.
    const clock = setInterval(() => {
      if (stateOf(video).loop !== mine || !video.isConnected) return clearInterval(clock);
      if (!reverse.of(video) && (video.currentTime >= mine.b || video.ended)) {
        seek(video, mine.a);
        if (video.paused && video.ended) video.play().catch(() => {});
      }
      return undefined;
    }, 40);
  }

  // --- Picture

  function setPicture(video, wanted) {
    const now = logic.cleanPicture(wanted);
    picture.apply(video, now);
    reverse.replace();
    if (settings.rememberPicture) saveSite({ picture: logic.pictureChanges(now) }, 400);
  }
  const PICTURE_KEYS = {
    brighter: ["brightness", 10], darker: ["brightness", -10], zoomIn: ["zoom", 5], zoomOut: ["zoom", -5],
  };
  function pictureKey(video, action) {
    const now = picture.of(video);
    if (action === "rotate") now.rotate = (now.rotate + 90) % 360;
    else if (action === "fit") now.fit = logic.FITS[(logic.FITS.indexOf(now.fit) + 1) % logic.FITS.length];
    else {
      const [name, step] = PICTURE_KEYS[action];
      now[name] += step;
    }
    const next = logic.cleanPicture(now);
    setPicture(video, next);
    if (action === "rotate") say(video, `${text("picture_turn")} ${next.rotate}°`, { icon: "turn" });
    else if (action === "fit") say(video, `${text("picture_bars")}: ${text(`fit_${next.fit}`)}`, { icon: "frame" });
    else say(video, `${text(`picture_${PICTURE_KEYS[action][0]}`)} ${next[PICTURE_KEYS[action][0]]} %`, { icon: "picture" });
  }

  // --- Quality

  const wantedQuality = () => site.quality ?? settings.quality;
  const levelName = (level) => (level.height ? `${logic.nominalHeight(level.width, level.height)}p` : level.text || "?");

  function qualityOffer(video) {
    const offer = player.levels(video);
    if (!offer) return null;
    // One entry per size. Two with the same size differ in data: best one wins.
    const byName = new Map();
    for (const level of offer.levels) {
      const name = levelName(level);
      const old = byName.get(name);
      const on = level.id === offer.current;
      if (!old) byName.set(name, { ...level, on });
      else if (level.bitrate > old.bitrate) byName.set(name, { ...level, on: on || old.on });
      else if (on) old.on = true;
    }
    const stream = offer.kind === "stream";
    const want = wantedQuality();
    const items = [...byName].map(([name, level]) => ({ text: name, id: level.id, name: logic.nominalHeight(level.width, level.height), on: stream ? want !== "auto" && logic.pickLevel(offer.levels, want)?.height === level.height : level.on }));
    items.sort((a, b) => b.name - a.name);
    const now = items.find((item) => item.on)?.text || (video.videoHeight ? `${logic.nominalHeight(video.videoWidth, video.videoHeight)}p` : "");
    return { kind: offer.kind, auto: stream ? want === "auto" : offer.auto, items, now, reload: stream && stateOf(video).askReload === true };
  }

  function setQuality(video, choice) {
    const offer = player.levels(video);
    if (!offer) return;
    const want = choice === "auto" ? "auto" : choice.name || "auto";
    // "Auto" is stored too when the general wish is something else.
    saveSite({ quality: want === settings.quality ? null : want });
    player.want(want);
    if (offer.kind === "stream") stateOf(video).askReload = true;
    else player.set(video, choice === "auto" ? "auto" : choice.id);
    say(video, want === "auto" ? text("quality_auto") : `${want}p`, { icon: "quality" });
  }

  // Players are often ready a little after the first picture: try a few times.
  const QUALITY_WAIT = [0, 400, 1000, 2000, 4000];
  function applyQuality(video) {
    const want = wantedQuality();
    if (want === "auto") return;
    const state = stateOf(video);
    const mine = (state.qualityRun = {});
    const attempt = (n) => {
      if (state.qualityRun !== mine || !isOn() || n >= QUALITY_WAIT.length) return;
      const offer = player.levels(video);
      const best = offer && logic.pickLevel(offer.levels, want);
      if (!best) {
        setTimeout(attempt, QUALITY_WAIT[n + 1] || 0, n + 1);
        return;
      }
      if (offer.kind !== "stream" && (offer.auto || offer.current !== best.id)) player.set(video, best.id);
    };
    attempt(0);
  }

  // --- Panel

  const panelActions = (video) => ({
    text,
    settings: () => settings,
    speedText,
    setSpeed: (speed) => setSpeed(video, speed, { quiet: true }),
    picture: () => picture.of(video),
    setPicture: (wanted) => setPicture(video, wanted),
    quality: () => qualityOffer(video),
    setQuality: (choice) => setQuality(video, choice),
  });
  const openPanel = (video, tab) => safely(() => ui.open(video, tab, panelActions(video)));

  // --- Overview of the keys

  let shownElsewhere = false; // another frame shows it: a key or click here closes it too
  const tellShown = (on) => send({ type: "pass", to: "all", message: { type: "overview", on } });
  function overview(video) {
    const works = (action, combo) => !(JUMPS.test(action) && NO_JUMPS.test(here.host)) && !(/^Arrow(Up|Down)$/.test(combo) && clipFeed());
    safely(() => {
      const format = (n) => logic.formatNumber(n, language, 2);
      const groups = keys.overview(settings, MCL.settings.GROUPS, { text, language, format, works });
      ui.overview(video, groups, text, () => tellShown(false));
      if (ui.showsKeys()) tellShown(true);
    });
  }
  const closeElsewhere = () => {
    if (!shownElsewhere) return;
    shownElsewhere = false;
    send({ type: "pass", to: "all", message: { type: "overview", close: true } });
  };
  MCL.listen(window, "pointerdown", closeElsewhere, true);

  const ACTIONS = {
    backSmall: (v) => jump(v, -settings.jumpSmall),
    forwardSmall: (v) => jump(v, settings.jumpSmall),
    backMedium: (v) => jump(v, -settings.jumpMedium),
    forwardMedium: (v) => jump(v, settings.jumpMedium),
    backLarge: (v) => jump(v, -settings.jumpLarge),
    forwardLarge: (v) => jump(v, settings.jumpLarge),
    volumeUp: (v) => volume(v, settings.volumeStep),
    volumeDown: (v) => volume(v, -settings.volumeStep),
    slower: (v) => setSpeed(v, v.playbackRate - settings.speedStep),
    faster: (v) => setSpeed(v, v.playbackRate + settings.speedStep),
    brighter: (v) => pictureKey(v, "brighter"),
    darker: (v) => pictureKey(v, "darker"),
    zoomIn: (v) => pictureKey(v, "zoomIn"),
    zoomOut: (v) => pictureKey(v, "zoomOut"),
    frameBack: (v, repeat) => frameStep(v, -1, repeat),
    frameForward: (v, repeat) => frameStep(v, 1, repeat),
  };
  // These do nothing more while a key is held down.
  const ONCE = {
    undoJump, playPause: playStop, playStop, playForward, reverse: playReverse, screenshot: shoot, fullscreen, mute, loop, overview,
    speedNormal: (v) => setSpeed(v, 1),
    speedStandard: (v) => anchor(v, settings.speedStandard),
    speedCheck: (v) => anchor(v, settings.speedCheck),
    speedHold: (v) => hold(v, true),
    panelQuality: (v) => openPanel(v, "quality"),
    panelPicture: (v) => openPanel(v, "picture"),
    fit: (v) => pictureKey(v, "fit"),
    rotate: (v) => pictureKey(v, "rotate"),
    pictureReset: (v) => {
      setPicture(v, null);
      say(v, text("picture_reset_done"));
    },
  };

  // What may go on while the video runs backwards. Everything else ends that
  // first, and the video goes on as it did before, or stays where it is.
  const BACKWARDS = /^(reverse|fullscreen|overview|panel|brighter|darker|zoom|fit|rotate|pictureReset)/;
  const STAYS = /^(play(Pause|Stop)|frame|screenshot)/;
  function leaveReverse(video, action = "") {
    const now = reverse.of(video);
    if (!now) return false;
    reverse.stop(video, { play: action === "playForward" || (now.playing && !STAYS.test(action)) });
    return true;
  }

  function run(video, action, repeat) {
    if (repeat && (ONCE[action] || action.startsWith("percent"))) return undefined;
    // Steps still waiting would take the video away from where it goes now.
    if (!/^(frame|overview|screenshot)/.test(action)) stateOf(video).stepping = null;
    const backwards = !BACKWARDS.test(action) && leaveReverse(video, action);
    if (action.startsWith("percent")) return percent(video, Number(action.slice(7)));
    videos.touch(video);
    if (backwards && action === "playForward") return say(video, speedText(video.playbackRate), { icon: "play", ...progress(video, video.currentTime) });
    if (ONCE[action]) return ONCE[action](video, backwards);
    const done = ACTIONS[action]?.(video, repeat);
    reverse.replace(); // the picture may have been zoomed
    return done;
  }

  // --- Keys -------------------------------------------------------------------------------

  const TYPING = /^(text|search|url|tel|email|password|number|date|datetime-local|month|time|week|)$/;
  const WIDGETS = "select, input, [role=slider], [role=listbox], [role=menu], [role=menubar], [role=tree], [role=grid], [role=tablist], [role=radiogroup], [role=spinbutton], [role=option], [role=menuitem], [role=tab]";

  function isTyping(element) {
    if (!(element instanceof Element)) return false;
    if (element.isContentEditable || document.designMode === "on") return true;
    if (element.localName === "textarea") return true;
    if (element.localName === "input") return TYPING.test((element.getAttribute("type") || "").toLowerCase());
    return Boolean(element.closest("[role=textbox], [role=searchbox], [role=combobox]"));
  }

  // A control outside the player that needs this key itself.
  function needsKey(element, combo, video) {
    if (!(element instanceof Element) || element === document.body || element === document.documentElement) return false;
    if (video && videos.inPlayer(element, video)) return false;
    if (element.closest(WIDGETS)) return true;
    return combo === "Space" && Boolean(element.closest("button, a[href], summary, [role=button], [role=link], [role=checkbox], [role=switch]")) && element.matches(":focus-visible");
  }

  const SCROLLS = /^(ArrowUp|ArrowDown|Space|PageUp|PageDown|Home|End)$/;
  const held = new Map(); // code of a key that was taken -> its action

  const swallow = (e) => {
    e.preventDefault();
    e.stopImmediatePropagation();
  };

  function actionFor(combo) {
    const action = actionOf.get(combo);
    if (action) return action;
    return settings.digits && /^[0-9]$/.test(combo) ? `percent${combo}` : "";
  }

  // Another frame that has a video in use, for a key pressed in this one.
  function otherFrame(scrolls) {
    let best = null;
    for (const [frameId, v] of others) {
      if (!v.used || (scrolls && !v.scroll)) continue;
      if (scrolls && isTop && !frameInView()) continue;
      if (!best || v.score > best.score) best = { frameId, score: v.score };
    }
    return best;
  }
  const largestFrame = () => [...document.querySelectorAll("iframe")].map((f) => ({ f, r: f.getBoundingClientRect() })).sort((a, b) => b.r.width * b.r.height - a.r.width * a.r.height)[0];
  function frameInView() {
    const big = largestFrame();
    if (!big) return false;
    const h = Math.min(big.r.bottom, innerHeight) - Math.max(big.r.top, 0);
    return h >= Math.min(big.r.height, innerHeight) * 0.5;
  }

  function onKeyDown(e) {
    if (!isOn() || !e.isTrusted || e.isComposing) return;
    closeElsewhere();
    // Any key closes the overview and then does what it always does. Shift and
    // the like alone do not count, they are the start of a combination.
    if (ui.showsKeys() && keys.fromEvent(e)) {
      ui.close();
      if (e.key === "Escape" || actionFor(keys.fromEvent(e)) === "overview") {
        swallow(e);
        held.set(e.code, { action: "overview" });
        return;
      }
    }
    if (ui.isOpen()) {
      if (e.key === "Escape") {
        swallow(e);
        ui.close();
        return;
      }
      if (ui.owns(e) && /^(Arrow|Tab|Enter|Home|End|Page| )/.test(e.key)) return; // the panel's own controls
    }
    const combo = keys.fromEvent(e);
    const action = combo && actionFor(combo);
    if (!action || (JUMPS.test(action) && NO_JUMPS.test(here.host))) return;
    if (/^Arrow(Up|Down)$/.test(combo) && clipFeed()) return;
    const target = e.composedPath()[0];
    if (isTyping(target)) return;

    const scrolls = SCROLLS.test(combo);
    const mine = videos.pick();
    if (mine && !(scrolls && !logic.takesScrollKeys(mine))) {
      if (!ui.owns(e) && needsKey(target, combo, mine.video)) return;
      swallow(e);
      held.set(e.code, { action, video: mine.video });
      run(mine.video, action, e.repeat);
      return;
    }
    const other = otherFrame(scrolls);
    if (!other || needsKey(target, combo, null)) return;
    swallow(e);
    held.set(e.code, { action, frameId: other.frameId });
    if (action === "fullscreen") {
      // Only the frame with the key press may ask for fullscreen.
      if (!e.repeat) frameFullscreen();
      return;
    }
    send({ type: "pass", to: other.frameId, message: { type: "run", action, repeat: e.repeat } });
  }

  function frameFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else largestFrame()?.f.requestFullscreen().catch(() => {});
  }

  function release(entry) {
    if (entry.action !== "speedHold") return;
    if (entry.video) hold(entry.video, false);
    else send({ type: "pass", to: entry.frameId, message: { type: "release" } });
  }

  function onKeyUp(e) {
    const entry = held.get(e.code);
    if (!entry) return;
    held.delete(e.code);
    // The page never saw the key go down, so it must not see it come up.
    swallow(e);
    release(entry);
  }

  MCL.listen(window, "keydown", onKeyDown, true);
  MCL.listen(window, "keyup", onKeyUp, true);
  MCL.listen(window, "keypress", (e) => held.size && e.isTrusted && held.has(e.code) && swallow(e), true);
  MCL.listen(window, "blur", () => {
    for (const entry of held.values()) release(entry);
    held.clear();
  });

  // --- Wheel ------------------------------------------------------------------------------

  let wheelRest = 0;
  function onWheel(e) {
    if (!isOn() || !e.isTrusted || e.ctrlKey || e.altKey || e.metaKey || ui.owns(e)) return;
    const video = videos.at(e.clientX, e.clientY);
    if (!video || (settings.wheel === "fullscreen" && !videos.isFullscreen(video))) return;
    const v = videos.describe(video);
    if (logic.isDecoration(v)) return;
    // Lists and menus inside a player keep their own scrolling.
    for (const element of e.composedPath()) {
      if (!(element instanceof Element) || element.contains(video)) break;
      if (element.scrollHeight > element.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(element).overflowY)) return;
    }
    swallow(e);
    // Shift turns the wheel sideways in most browsers.
    const amount = e.deltaY || e.deltaX;
    wheelRest = Math.sign(amount) === Math.sign(wheelRest) ? wheelRest + amount : amount;
    const NOTCH = e.deltaMode === 0 ? 50 : 1; // px of a touchpad, or lines
    if (Math.abs(wheelRest) < NOTCH) return;
    const up = wheelRest < 0;
    wheelRest = 0;
    if (!e.shiftKey) run(video, up ? "volumeUp" : "volumeDown", false);
    else if (!NO_JUMPS.test(here.host)) run(video, up ? "forwardSmall" : "backSmall", false);
  }

  // A wheel listener that may stop the scrolling makes every page a little
  // less smooth, so it is only there while it can be needed.
  let wheelOn = false;
  function wheel() {
    const wanted = isOn() && (settings.wheel === "always" || (settings.wheel === "fullscreen" && Boolean(document.fullscreenElement)));
    if (wanted === wheelOn) return;
    wheelOn = wanted;
    if (wanted) addEventListener("wheel", onWheel, { capture: true, passive: false });
    else removeEventListener("wheel", onWheel, { capture: true });
  }
  MCL.listen(document, "fullscreenchange", wheel);
  MCL.onRewritten.push(() => {
    wheelOn = false; // gone with the others
    wheel();
  });

  let lastInput = 0;
  for (const name of ["pointerdown", "pointerup", "click", "keydown"]) MCL.listen(window, name, (e) => e.isTrusted && (lastInput = Date.now()), true);

  // --- What the videos report ------------------------------------------------------------------

  const isVideo = (thing) => thing instanceof HTMLVideoElement;

  const MEDIA = {
    loadstart(video) {
      hold(video, false);
      states.set(video, fresh());
      videos.noteOf(video).left = false;
      announce();
    },
    loadedmetadata(video) {
      stateOf(video).began = Date.now();
      if (isOn()) {
        applySpeed(video);
        applyPicture(video);
        applyQuality(video);
      }
      announce();
    },
    playing(video) {
      stateOf(video).autoPaused = false;
      stateOf(video).began = Date.now();
      if (isOn()) {
        applySpeed(video);
        resume(video);
      }
      announce();
    },
    pause(video) {
      savePosition(video, true);
      announce();
    },
    volumechange: () => announce(),
    emptied: () => announce(),
    resize: (video) => picture.refresh(video),
    ratechange(video) {
      const state = stateOf(video);
      if (state.hold !== null || state.speed === null || Math.abs(video.playbackRate - state.speed) < 0.001 || !isOn()) return;
      // Somebody else changed it. Right after a click or key it was the user in
      // the page's own menu, otherwise the page itself: then ours comes back,
      // but not forever, two programs must not fight over it. A click on play
      // does not count, many pages reset the speed just then.
      const now = Date.now();
      if (now - lastInput < 500 && now - state.began > 1000) {
        // A player that does not go as fast as L wants has not been told a wish.
        const { shuttle } = state;
        setSpeed(video, video.playbackRate, { quiet: true, keep: shuttle === null });
        state.shuttle = shuttle;
      } else if (state.speedTries < 5) {
        state.speedTries++;
        video.playbackRate = state.speed;
      }
    },
    seeking(video) {
      const state = stateOf(video);
      if (Date.now() - state.ownSeek > 300 && Math.abs(video.currentTime - state.lastTime) > 1.5 && state.lastTime > 0) {
        remember(state, state.lastTime, "page"); // a click on the page's own bar
        state.lastTime = video.currentTime;
      }
    },
    timeupdate(video) {
      const state = stateOf(video);
      if (!video.seeking) state.lastTime = video.currentTime;
      picture.keep(video);
      savePosition(video, false);
    },
  };

  videos.eachRoot((root) => {
    for (const [name, react] of Object.entries(MEDIA)) {
      (root === document ? MCL.listen.bind(null, root) : root.addEventListener.bind(root))(name, (e) => isVideo(e.target) && !reverse.of(e.target) && react(e.target), true);
    }
  });

  function applySpeed(video) {
    if (!settings.rememberSpeed || !site.speed || range(video).live) return;
    const state = stateOf(video);
    if (state.speed === null) setSpeed(video, site.speed, { keep: false, quiet: true });
    else if (state.hold === null && video.playbackRate !== state.speed) video.playbackRate = state.speed;
  }

  function applyPicture(video) {
    if (settings.rememberPicture && site.picture && !logic.isDecoration(videos.describe(video))) picture.apply(video, site.picture);
  }

  // --- Carry on where it stopped

  const ENDING = 0.95; // the credits count as watched
  const SAVE_EVERY = 10000; // ms
  const pageAddress = () => (isTop ? location.href : here.url || location.href);
  const canResume = (video) => settings.resume && !here.private && !NO_JUMPS.test(here.host) && Number.isFinite(video.duration) && video.duration >= settings.resumeMinutes * 60 && !(video.muted && video.loop);

  function savePosition(video, now) {
    const state = stateOf(video);
    if (!isOn() || !state.resumed || !canResume(video) || (!now && Date.now() - state.saved < SAVE_EVERY)) return;
    state.saved = Date.now();
    const time = video.currentTime;
    const done = time < 10 || time > video.duration * ENDING;
    send({ type: "position", key: logic.positionKey(pageAddress(), video.duration), time: done ? null : Math.round(time * 10) / 10 });
  }

  async function resume(video) {
    const state = stateOf(video);
    if (state.resumed || !canResume(video)) return;
    state.resumed = true;
    if (video.currentTime > 5 || logic.hasStartTime(pageAddress())) return; // the page or the link has chosen already
    const time = await send({ type: "positionOf", key: logic.positionKey(pageAddress(), video.duration) });
    if (!Number.isFinite(time) || stateOf(video) !== state || video.currentTime > 8 || time >= video.duration) return;
    state.jumps.push(0);
    seek(video, time);
    say(video, text("resumed", logic.formatTime(time)), { below: text("resumed_hint", keys.label(settings.keys.undoJump, language)), time: 4000 });
  }

  MCL.listen(window, "pagehide", () => {
    for (const video of videos.all()) savePosition(video, true);
    send({ type: "pass", to: "all", message: { type: "video", video: null } });
  });
  MCL.listen(window, "pageshow", (e) => e.persisted && announce());

  // --- Pause when somebody looks elsewhere

  function autoPause(reason) {
    if (!isOn() || !(site[reason] ?? settings[reason])) return;
    for (const video of videos.all()) {
      leaveReverse(video, "playStop");
      const v = videos.describe(video);
      if (!v.playing || v.muted) continue;
      stateOf(video).autoPaused = true;
      video.pause();
      stateOf(video).autoPaused = true; // "pause" itself must not clear it
    }
  }
  function autoPlay() {
    for (const video of videos.all()) {
      const state = stateOf(video);
      if (!state.autoPaused) continue;
      state.autoPaused = false;
      if (settings.playOnReturn && video.paused) Promise.resolve(video.play()).catch(() => {});
    }
  }
  MCL.listen(document, "visibilitychange", () => {
    if (!document.hidden) return autoPlay();
    // Nothing is drawn in a hidden tab, so nothing can run backwards there.
    for (const video of videos.all()) leaveReverse(video, "playStop");
    return autoPause("pauseOnTab");
  });

  // A click into another frame of the page is a blur too. Only the top frame
  // knows whether the window really lost the focus, so it is asked.
  const askTop = () => setTimeout(() => (isTop ? checkFocus() : send({ type: "pass", to: 0, message: { type: "checkFocus" } })), 60);
  let hadFocus = true;
  function checkFocus() {
    const has = document.hasFocus();
    if (has === hadFocus) return;
    hadFocus = has;
    const message = { type: "focus", has };
    onMessage(message);
    send({ type: "pass", to: "all", message });
  }
  MCL.listen(window, "blur", askTop);
  MCL.listen(window, "focus", askTop);

  // --- Between the frames --------------------------------------------------------------------------

  function summary() {
    const v = videos.pick();
    if (!v) return null;
    return { used: true, scroll: logic.takesScrollKeys(v), score: v.score };
  }

  let announceTimer = 0;
  let told = "null";
  function announce(always) {
    if (isTop && !always) return; // nobody else needs to know about the top frame
    clearTimeout(announceTimer);
    announceTimer = setTimeout(() => {
      const video = summary();
      const now = JSON.stringify(video);
      if (now === told && !always) return;
      told = now;
      send({ type: "pass", to: "all", message: { type: "video", video } });
    }, 50);
  }
  if (!isTop) {
    MCL.listen(window, "pointerup", () => announce(), true);
    MCL.listen(window, "resize", () => announce());
  }

  function status() {
    const v = videos.pick() || (videos.all().length ? videos.describe(videos.all()[0]) : null);
    if (!v) return null;
    const quality = qualityOffer(v.video);
    return { frameId: here.frameId, speed: v.video.playbackRate, score: v.score || 0, quality: quality && { ...quality, items: quality.items.map(({ text: name }) => name) } };
  }

  // Every frame is asked and the first answer counts. So a frame without a
  // video says nothing, and one whose video is hardly in use waits a little.
  function answerStatus(reply) {
    const now = status();
    if (!now || !reply) return false;
    if (now.score > 0) reply(now);
    else setTimeout(() => reply(now), 120);
    return true;
  }

  function onMessage(message, sender, reply) {
    switch (message.type) {
      case "video":
        if (message.from !== here.frameId) {
          if (message.video) others.set(message.from, message.video);
          else others.delete(message.from);
        }
        break;
      case "who":
        if (!isTop) announce(true);
        break;
      case "run": {
        const v = videos.pick();
        if (v && isOn()) run(v.video, message.action, message.repeat);
        break;
      }
      case "overview":
        if (message.close) {
          if (ui.showsKeys()) ui.close();
        } else if (message.from !== here.frameId) shownElsewhere = message.on === true;
        break;
      case "release":
        for (const video of videos.all()) hold(video, false);
        break;
      case "checkFocus":
        if (isTop) checkFocus();
        break;
      case "focus":
        if (message.has) autoPlay();
        else autoPause("pauseOnBlur");
        break;
      // From the small window of the button in the toolbar.
      case "status":
        return answerStatus(reply);
      case "set": {
        const video = (videos.pick() || { video: videos.all()[0] }).video;
        if (!video) break;
        if (message.speed) setSpeed(video, message.speed);
        if (message.quality) {
          const offer = qualityOffer(video);
          const item = message.quality === "auto" ? "auto" : offer?.items.find((i) => i.text === message.quality);
          if (item) setQuality(video, item);
        }
        if (message.panel) openPanel(video, message.panel);
        reply?.(status());
        break;
      }
      default:
    }
    return false;
  }
  api.runtime.onMessage.addListener((message, sender, reply) => onMessage(message, sender, reply));

  // --- Settings --------------------------------------------------------------------------------------

  let waiting = {};
  let saveTimer = 0;
  // part: the values to change for this site, null takes one away
  function saveSite(part, delay = 0) {
    for (const [name, value] of Object.entries(part)) {
      if (value === null) delete site[name];
      else site[name] = value;
    }
    if (here.private || !here.host) return; // nothing of a private window is kept
    Object.assign(waiting, part);
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      send({ type: "site", host: here.host, part: waiting });
      waiting = {};
    }, delay);
  }

  function use(stored, sites) {
    settings = MCL.settings.clean(stored);
    site = MCL.settings.cleanSite((sites || {})[here.host]);
    actionOf = keys.byCombo(settings.keys);
    language = MCL.i18n.choose(settings.language, api.i18n?.getUILanguage?.());
    text = (key, ...args) => MCL.i18n.text(language, key, ...args);
    player.want(site.off ? "auto" : wantedQuality());
    wheel();
  }

  async function start() {
    const [told2, stored] = await Promise.all([send({ type: "hello" }), api.storage.local.get(["settings", "sites"]).catch(() => ({}))]);
    if (told2) here = told2;
    started = true;
    use(stored.settings, stored.sites);
    for (const video of videos.all()) if (video.readyState > 0) MEDIA.loadedmetadata(video);
    for (const video of videos.all()) if (!video.paused) MEDIA.playing(video);
    send({ type: "pass", to: "all", message: { type: "who" } });
  }

  api.storage.onChanged.addListener(async (changes, area) => {
    if (area !== "local" || !started || !(changes.settings || changes.sites)) return;
    const before = JSON.stringify(site);
    const stored = await api.storage.local.get(["settings", "sites"]).catch(() => null);
    if (!stored || Object.keys(waiting).length) return;
    use(stored.settings, stored.sites);
    if (JSON.stringify(site) === before) return;
    for (const video of videos.all()) {
      if (site.off) leaveReverse(video);
      if (site.off) picture.apply(video, null);
      else applyPicture(video);
    }
    if (site.off) ui.close();
  });

  start();
})();
