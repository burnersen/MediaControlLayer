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

  MCL.keys = { fromEvent, label, byCombo };
})();
