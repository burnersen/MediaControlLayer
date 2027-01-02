// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// The building blocks of what is shown on a video: buttons, sliders, groups,
// keys. Styles are set one by one because many pages forbid style sheets.
// Nothing here blurs what lies behind it, that would cost a video its rhythm.
"use strict";

(() => {
  const MCL = (globalThis.MCL = globalThis.MCL || {});
  const { icons } = MCL;

  // The house style in its dark form: it always lies on a video.
  const COLOUR = {
    back: "linear-gradient(180deg, rgba(27, 40, 69, .97), rgba(13, 20, 35, .97))", edge: "1px solid rgba(255, 255, 255, .1)",
    soft: "rgba(255, 255, 255, .05)", card: "rgba(255, 255, 255, .08)", line: "rgba(255, 255, 255, .15)", trough: "rgba(0, 0, 0, .28)",
    text: "#eaf0fa", muted: "#a3b0c8", amber: "#ffc400", bright: "#ffd03a", on: "linear-gradient(180deg, #ffd23d, #ffc000)", onAmber: "#1c3f78",
  };
  const FONT = '"Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, Roboto, Inter, Arial, sans-serif';

  const css = (element, values) => {
    for (const [name, value] of Object.entries(values)) element.style.setProperty(name, value);
    return element;
  };
  const make = (tag, values, ...inside) => {
    const element = css(document.createElement(tag), values || {});
    element.append(...inside.filter((part) => part !== undefined && part !== null));
    return element;
  };

  // look: "chip", "round", "tab", "row" or "quiet"
  const LOOKS = {
    chip: { padding: "8px 4px", "border-radius": "10px", "justify-content": "center", background: COLOUR.card },
    tab: { padding: "7px 2px", "border-radius": "10px", "justify-content": "center", background: "transparent", color: COLOUR.muted, flex: "1 1 0" },
    round: { width: "36px", height: "36px", "border-radius": "50%", "justify-content": "center", background: COLOUR.card, flex: "none" },
    row: { padding: "9px 12px", "border-radius": "12px", background: COLOUR.soft, width: "100%", "font-size": "14px", gap: "9px" },
    quiet: { padding: "7px", "border-radius": "10px", "justify-content": "center", background: "transparent", color: COLOUR.muted, width: "100%" },
  };
  function button(look, { text, icon, size = 16, name, on, parts = [] }, click) {
    const b = make("button", {
      display: "flex", "align-items": "center", gap: "6px", margin: "0", border: "0", cursor: "pointer", "box-sizing": "border-box", "min-width": "0",
      font: `600 13px/1.3 ${FONT}`, color: COLOUR.text, "text-align": "left", "font-variant-numeric": "tabular-nums", ...LOOKS[look],
      ...(on && look === "row" ? { background: "rgba(255, 196, 0, .14)", "box-shadow": `inset 0 0 0 1.5px ${COLOUR.amber}`, color: COLOUR.bright } : {}),
      ...(on && look !== "row" ? { background: COLOUR.on, color: COLOUR.onAmber, "box-shadow": "0 2px 8px rgba(255, 196, 0, .28)" } : {}),
    }, icon && icons.make(icon, size), text && make("span", {}, text), ...parts);
    b.type = "button";
    if (name) b.setAttribute("aria-label", name);
    if (on !== undefined) b.setAttribute("aria-pressed", String(Boolean(on)));
    b.addEventListener("click", click);
    b.addEventListener("pointerenter", () => css(b, { filter: "brightness(1.18)" }));
    b.addEventListener("pointerleave", () => b.style.removeProperty("filter"));
    b.addEventListener("focus", () => b.matches(":focus-visible") && css(b, { outline: `2px solid ${COLOUR.amber}`, "outline-offset": "2px" }));
    b.addEventListener("blur", () => b.style.removeProperty("outline"));
    return b;
  }

  const grid = (columns, ...children) => make("div", { display: "grid", "grid-template-columns": `repeat(${columns}, minmax(0, 1fr))`, gap: "6px", margin: "4px 0 8px" }, ...children);
  const small = (text, values) => make("div", { color: COLOUR.muted, "font-size": "12.5px", ...values }, text);

  function group(icon, title, ...children) {
    const head = make("div", { display: "flex", "align-items": "center", gap: "7px", font: `650 12.5px/1.3 ${FONT}`, color: COLOUR.bright, "margin-bottom": "4px" }, icons.make(icon, 15), title);
    return make("div", { background: COLOUR.soft, "border-radius": "14px", padding: "9px 12px 7px", "margin-bottom": "8px" }, head, ...children);
  }

  const bar = (part, width) => make("div", { height: "5px", "border-radius": "3px", background: COLOUR.line, width, overflow: "hidden", flex: "none" },
    make("div", { height: "100%", width: `${Math.round(Math.min(1, Math.max(0, part)) * 100)}%`, background: COLOUR.amber, "border-radius": "3px" }));

  // The browser's own slider lies invisible on top and does the work, so
  // mouse, touch and keyboard work as everywhere. What is seen is drawn.
  const KNOB = 16; // px
  function slider(name, rule, value, label, change) {
    const place = (v) => (v - rule.min) / (rule.max - rule.min);
    const left = (p) => `calc(${p * 100}% + ${KNOB / 2 - p * KNOB}px)`;
    const input = make("input", { position: "absolute", inset: "0", width: "100%", height: "100%", margin: "0", opacity: "0", cursor: "pointer" });
    Object.assign(input, { type: "range", min: rule.min, max: rule.max, step: rule.step || 1, value });
    input.dataset.name = name;
    input.setAttribute("aria-label", label);
    const fill = make("div", { position: "absolute", top: "calc(50% - 2.5px)", height: "5px", background: COLOUR.amber, "border-radius": "3px" });
    const knob = make("div", { position: "absolute", top: `calc(50% - ${KNOB / 2}px)`, width: `${KNOB}px`, height: `${KNOB}px`, "margin-left": `${-KNOB / 2}px`, "border-radius": "50%", background: "#fff" });
    const normal = place(rule.value);
    const mark = normal > 0 && make("div", { position: "absolute", top: "calc(50% - 5px)", left: left(normal), width: "2px", height: "10px", "margin-left": "-1px", "border-radius": "1px", background: "rgba(255, 255, 255, .32)" });
    const shown = make("span", { "text-align": "right", "font-variant-numeric": "tabular-nums" });
    const draw = () => {
      const now = Number(input.value);
      const changed = now !== rule.value;
      shown.textContent = rule.unit === "%" ? `${now} %` : `${now}${rule.unit}`;
      css(shown, { color: changed ? COLOUR.bright : COLOUR.muted, "font-weight": changed ? "650" : "500" });
      const [from, to] = [normal, place(now)].sort((a, b) => a - b);
      css(fill, { left: left(from), width: `calc(${(to - from) * 100}% - ${(to - from) * KNOB}px)` });
      const ring = input.matches(":focus-visible") ? `0 0 0 3px ${COLOUR.amber}, ` : changed ? "0 0 0 3px rgba(255, 196, 0, .35), " : "";
      css(knob, { left: left(place(now)), "box-shadow": `${ring}0 1px 4px rgba(0, 0, 0, .5)` });
    };
    input.addEventListener("input", () => {
      draw();
      change(Number(input.value));
    });
    input.addEventListener("dblclick", () => {
      input.value = rule.value;
      draw();
      change(rule.value);
    });
    for (const type of ["focus", "blur"]) input.addEventListener(type, draw);
    draw();
    const track = make("div", { position: "absolute", left: "0", right: "0", top: "calc(50% - 2.5px)", height: "5px", "border-radius": "3px", background: COLOUR.line });
    return make("div", { display: "grid", "grid-template-columns": "92px minmax(0, 1fr) 50px", gap: "10px", "align-items": "center", height: "26px", font: `500 13px/1.3 ${FONT}` },
      make("span", { "white-space": "nowrap" }, label), make("div", { position: "relative", height: "100%" }, track, ...(mark ? [mark] : []), fill, knob, input), shown);
  }

  const key = (text) => make("span", {
    display: "inline-block", "box-sizing": "border-box", "min-width": "29px", padding: "3px 8px", "text-align": "center", font: `650 12.5px/1.4 ${FONT}`, color: "#fff", "white-space": "nowrap",
    background: "linear-gradient(180deg, #3c4d75, #2b3a5c)", border: "1px solid #4a5b84", "border-bottom": "3px solid #182238", "border-radius": "8px",
  }, text);

  MCL.parts = { COLOUR, FONT, css, make, button, grid, small, group, bar, slider, key };
})();
