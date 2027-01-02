// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// Turns a key press into a name like "Shift+ArrowLeft" and back into
// something readable. The same name is used for recording a key in the
// settings and for recognising it on a page.
"use strict";

(() => {
  const MCL = (globalThis.MCL = globalThis.MCL || {});
  const MODIFIERS = ["Control", "Shift", "Alt", "Meta", "AltGraph", "OS", "CapsLock", "NumLock", "ScrollLock", "Fn", "Dead", "Process", "Unidentified"];

  // The name of the key alone. Letters follow the keyboard layout (German Z
  // stays Z); a layout without Latin letters falls back to the place of the key.
  function keyName(e) {
    const key = e.key;
    if (!key || MODIFIERS.includes(key)) return "";
    if (key === " " || key === "Spacebar") return "Space";
    const digit = /^(?:Digit|Numpad)([0-9])$/.exec(e.code || "");
    // With the number lock off the keypad sends arrows, and those should count.
    if (digit && !(e.code.startsWith("Numpad") && key.length > 1)) return digit[1];
    if (key === "+") return "Plus"; // "+" is the separator
    if (key.length > 1) return key;
    if (/^[a-z]$/i.test(key)) return key.toUpperCase();
    const place = /^Key([A-Z])$/.exec(e.code || "");
    if (place && key.charCodeAt(0) > 0x24f) return place[1];
    return key;
  }

  function fromEvent(e) {
    const name = keyName(e);
    if (!name) return "";
    // AltGr counts as Ctrl+Alt on Windows: then the typed character is meant.
    const altGr = typeof e.getModifierState === "function" && e.getModifierState("AltGraph");
    let out = "";
    if (e.ctrlKey && !altGr) out += "Ctrl+";
    if (e.altKey && !altGr) out += "Alt+";
    if (e.shiftKey) out += "Shift+";
    if (e.metaKey) out += "Meta+";
    return out + name;
  }

  const WORDS = {
    en: { Ctrl: "Ctrl", Alt: "Alt", Shift: "Shift", Meta: "Win", ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓", Space: "Space", Plus: "+" },
    de: { Ctrl: "Strg", Alt: "Alt", Shift: "Umschalt", Meta: "Win", ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓", Space: "Leertaste", Plus: "+", Delete: "Entf", Insert: "Einfg", PageUp: "Bild auf", PageDown: "Bild ab", Home: "Pos1", End: "Ende", Backspace: "Rücktaste" },
  };

  function label(combo, language) {
    const words = WORDS[language] || WORDS.en;
    return combo ? combo.split("+").map((part) => words[part] || part).join(" + ") : "";
  }

  // The actions that share a key, as a map from key to action. The first one
  // in the table wins; the settings page warns about the others.
  function byCombo(keys) {
    const map = new Map();
    for (const [action, combo] of Object.entries(keys)) if (combo && !map.has(combo)) map.set(combo, action);
    return map;
  }

  // Two actions that belong together share a line: their text, and the setting
  // that stands in it.
  const PAIRS = {
    backSmall: ["forwardSmall", "overview_seconds", "jumpSmall"],
    backMedium: ["forwardMedium", "overview_seconds", "jumpMedium"],
    backLarge: ["forwardLarge", "overview_seconds", "jumpLarge"],
    frameBack: ["frameForward", "overview_frame"],
    volumeDown: ["volumeUp", "overview_volume"],
    slower: ["faster", "overview_speed"],
    darker: ["brighter", "overview_bright"],
    zoomOut: ["zoomIn", "overview_zoom"],
  };
  const SPEEDS = ["speedStandard", "speedCheck", "speedHold"];

  // The parts of one or two combinations: [Shift] + [left] [right], or both
  // written out when they have nothing in common.
  function keyParts(combos, language) {
    const words = WORDS[language] || WORDS.en;
    const split = combos.map((combo) => combo.split("+").map((part) => words[part] || part));
    const plus = (list) => list.flatMap((part, i) => (i ? [{ text: "+" }, { key: part }] : [{ key: part }]));
    const [a, b] = split;
    if (!b) return plus(a);
    if (a.slice(0, -1).join("+") === b.slice(0, -1).join("+")) return [...plus(a), { key: b.at(-1) }];
    return [...plus(a), { text: "/" }, ...plus(b)];
  }

  // Everything the overview shows, made from the settings alone, so it always
  // says what the keys really do. works(action, combo): whether it does
  // anything on this page. format: writes a number.
  function overview(settings, groups, { text, language, format, works = () => true }) {
    const real = byCombo(settings.keys);
    const comboOf = (action) => {
      const combo = settings.keys[action];
      return combo && real.get(combo) === action && works(action, combo) ? combo : "";
    };
    const out = [];
    for (const [title, actions] of Object.entries(groups)) {
      const rows = [];
      const done = new Set();
      for (const action of actions) {
        if (done.has(action)) continue;
        const [other, pairText, setting] = PAIRS[action] || [];
        const combo = comboOf(action);
        const second = other && actions.includes(other) ? comboOf(other) : "";
        if (combo && second) {
          done.add(other);
          rows.push({ text: text(pairText, setting && format(settings[setting])), keys: keyParts([combo, second], language) });
        } else if (combo) {
          const name = text(`key_${action}`);
          rows.push({ text: SPEEDS.includes(action) ? `${name} (${format(settings[action])}×)` : name, keys: keyParts([combo], language) });
        }
      }
      if (title === "group_jump" && settings.digits && works("percent", "0")) rows.push({ text: text("overview_digits"), keys: [{ key: "0" }, { text: text("overview_to") }, { key: "9" }] });
      if (rows.length) out.push({ title, rows });
    }
    return out;
  }

  MCL.keys = { fromEvent, label, byCombo, keyParts, overview };
})();
