// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// Every setting in one table: default, kind and limits. Whatever comes out of
// the storage goes through clean(), so a broken or old value can never stop
// the extension, it only falls back to its default.
"use strict";

(() => {
  const MCL = (globalThis.MCL = globalThis.MCL || {});

  // kind: "number" (min, max), "flag", "choice" (values)
  const TABLE = {
    language: { kind: "choice", values: ["auto", "de", "en"], value: "auto" },
    theme: { kind: "choice", values: ["auto", "light", "dark"], value: "auto" },

    jumpSmall: { kind: "number", min: 0.1, max: 600, value: 10 },
    jumpMedium: { kind: "number", min: 0.1, max: 600, value: 30 },
    jumpLarge: { kind: "number", min: 0.1, max: 3600, value: 60 },
    digits: { kind: "flag", value: true },
    volumeStep: { kind: "number", min: 1, max: 50, value: 5 },
    wheel: { kind: "choice", values: ["off", "fullscreen", "always"], value: "fullscreen" },

    speedStep: { kind: "number", min: 0.01, max: 1, value: 0.05 },
    speedStandard: { kind: "number", min: 0.1, max: 16, value: 1.25 },
    speedCheck: { kind: "number", min: 0.1, max: 16, value: 1.75 },
    speedHold: { kind: "number", min: 0.1, max: 16, value: 2 },
    rememberSpeed: { kind: "flag", value: true },

    quality: { kind: "choice", values: ["auto", 4320, 2160, 1440, 1080, 720, 480, 360], value: "auto" },
    rememberPicture: { kind: "flag", value: true },

    shotFormat: { kind: "choice", values: ["png", "jpg"], value: "png" },
    shotQuality: { kind: "number", min: 10, max: 100, value: 92 },

    osd: { kind: "flag", value: true },
    resume: { kind: "flag", value: true },
    resumeMinutes: { kind: "number", min: 1, max: 600, value: 5 },
    pauseOnTab: { kind: "flag", value: false },
    pauseOnBlur: { kind: "flag", value: false },
    playOnReturn: { kind: "flag", value: true },
  };

  // Every action that can have a key. "scroll" marks the keys a page normally
  // scrolls with: they are only taken while the video is really in use.
  const KEYS = {
    backSmall: "ArrowLeft",
    forwardSmall: "ArrowRight",
    backMedium: "Shift+ArrowLeft",
    forwardMedium: "Shift+ArrowRight",
    backLarge: "Ctrl+ArrowLeft",
    forwardLarge: "Ctrl+ArrowRight",
    undoJump: "U",
    frameBack: ",",
    frameForward: ".",
    playPause: "Space",
    reverse: "J",
    playStop: "K",
    playForward: "L",
    fullscreen: "F",
    mute: "M",
    volumeUp: "ArrowUp",
    volumeDown: "ArrowDown",
    slower: "S",
    faster: "D",
    speedNormal: "R",
    speedStandard: "G",
    speedCheck: "H",
    speedHold: "X",
    loop: "A",
    panelQuality: "Q",
    panelPicture: "B",
    screenshot: "P",
    overview: "E",
    brighter: "",
    darker: "",
    zoomIn: "",
    zoomOut: "",
    fit: "",
    rotate: "",
    pictureReset: "",
  };

  // The groups in which the settings page and the overview show the keys.
  const GROUPS = {
    group_jump: ["backSmall", "forwardSmall", "backMedium", "forwardMedium", "backLarge", "forwardLarge", "frameBack", "frameForward", "undoJump"],
    group_play: ["playPause", "reverse", "playStop", "playForward", "fullscreen", "mute", "volumeDown", "volumeUp"],
    group_speed: ["slower", "faster", "speedNormal", "speedStandard", "speedCheck", "speedHold"],
    group_more: ["panelQuality", "panelPicture", "loop", "screenshot", "overview"],
    group_picture: ["darker", "brighter", "zoomOut", "zoomIn", "fit", "rotate", "pictureReset"],
  };

  // Raised when a default changes that is stored with the settings anyway.
  const EDITION = 3;
  const COMBO = /^(?:(?:Ctrl|Alt|Shift|Meta)\+){0,4}[^+\s]{1,30}$/;

  function cleanValue(rule, value) {
    if (rule.kind === "flag") return typeof value === "boolean" ? value : rule.value;
    if (rule.kind === "choice") return rule.values.includes(value) ? value : rule.value;
    const n = Number(value);
    if (value === null || value === "" || !Number.isFinite(n)) return rule.value;
    return Math.min(rule.max, Math.max(rule.min, n));
  }

  function clean(stored) {
    const from = stored && typeof stored === "object" ? { ...stored } : {};
    // Until 0.1.0 a jump was 3 and 10 seconds. Whoever never changed that gets
    // the new lengths, also when other settings were saved.
    if (!(from.edition >= 2) && from.jumpSmall === 3 && from.jumpMedium === 10) {
      delete from.jumpSmall;
      delete from.jumpMedium;
    }
    const out = { edition: EDITION };
    for (const [name, rule] of Object.entries(TABLE)) out[name] = cleanValue(rule, from[name]);
    const keys = {};
    if (from.keys && typeof from.keys === "object") for (const action of Object.keys(KEYS)) if (action in from.keys) keys[action] = from.keys[action];
    // Until 0.2.0 the loop was on L, which now plays forwards. It moves to A,
    // but not when the user has given A to something else.
    if (!(from.edition >= 3) && keys.loop === "L" && !Object.values(keys).includes("A")) delete keys.loop;
    out.keys = {};
    for (const [action, combo] of Object.entries(KEYS)) {
      const own = keys[action];
      if (own === "" || (typeof own === "string" && COMBO.test(own))) out.keys[action] = own;
      // A new action never takes a key the user has given to something else.
      else out.keys[action] = Object.values(keys).includes(combo) ? "" : combo;
    }
    return out;
  }

  // What is remembered for one site. Only known values, nothing else.
  function cleanSite(stored) {
    const from = stored && typeof stored === "object" ? stored : {};
    const out = {};
    if (from.off === true) out.off = true;
    if (Number.isFinite(from.speed) && from.speed >= 0.1 && from.speed <= 16) out.speed = from.speed;
    if (TABLE.quality.values.includes(from.quality) || (Number.isInteger(from.quality) && from.quality > 0)) out.quality = from.quality;
    if (typeof from.pauseOnTab === "boolean") out.pauseOnTab = from.pauseOnTab;
    if (typeof from.pauseOnBlur === "boolean") out.pauseOnBlur = from.pauseOnBlur;
    if (from.picture && typeof from.picture === "object") out.picture = from.picture;
    return out;
  }

  MCL.settings = { TABLE, KEYS, GROUPS, clean, cleanSite };
})();
