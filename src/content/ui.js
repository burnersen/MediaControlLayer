// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// Everything the extension shows on a page: the short message on the video
// ("+3 s") and the panel for quality, speed and picture. It lives in a
// hidden part of its own in the browser's top layer, so no page can style it
// or cover it, also not in fullscreen. Styles are set one by one because
// many pages forbid style sheets.
"use strict";

(() => {
  const MCL = (globalThis.MCL = globalThis.MCL || {});
  const { logic, videos } = MCL;

  // The house style in its dark form: it always lies on a video.
  const COLOUR = { back: "rgba(15, 21, 34, .94)", card: "#1f2d48", line: "#2a3650", text: "#e7ecf5", muted: "#9aa6bd", amber: "#ffc400", onAmber: "#1c3f78" };
  const FONT = '"Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif';

  const css = (element, values) => {
    for (const [name, value] of Object.entries(values)) element.style.setProperty(name, value);
    return element;
  };
  const make = (tag, values, text) => {
    const element = css(document.createElement(tag), values || {});
    if (text !== undefined) element.textContent = text;
    return element;
  };

  let host = null;
  let root = null;
  let message = null;
  let panel = null; // { element, video, tab, draw }
  let timer = 0;

  function ready() {
    if (host && host.isConnected) return;
    host = document.createElement("mcl-layer");
    for (const [name, value] of Object.entries({
      all: "initial", position: "fixed", inset: "0", width: "100%", height: "100%", margin: "0", padding: "0", border: "0", background: "transparent",
      overflow: "visible", "pointer-events": "none", "z-index": "2147483647", "max-width": "none", "max-height": "none",
    })) host.style.setProperty(name, value, "important");
    host.setAttribute("popover", "manual");
    root = host.attachShadow({ mode: "open" });
    message = make("div", {
      position: "fixed", transform: "translateX(-50%)", display: "none", padding: "9px 16px", "border-radius": "12px", background: COLOUR.back, color: COLOUR.text,
      font: `600 17px/1.35 ${FONT}`, "text-align": "center", "white-space": "pre-line", "pointer-events": "none", "box-sizing": "border-box",
    });
    message.setAttribute("role", "status");
    root.append(message);
    (document.body || document.documentElement).append(host);
    raise();
  }

  // Last in the top layer means on top. Fullscreen puts itself there too.
  function raise() {
    if (!host || !host.isConnected || typeof host.showPopover !== "function") return;
    try {
      if (host.matches(":popover-open")) host.hidePopover();
      host.showPopover();
    } catch {
      // without the top layer the z-index has to do
    }
  }

  document.addEventListener("fullscreenchange", () => {
    if (panel || (message && message.style.display !== "none")) raise();
  });

  function hide() {
    if (message) message.style.display = "none";
    if (!panel && host) {
      try {
        host.hidePopover();
      } catch {
        // was not open
      }
    }
  }

  const SHOWN = 1100; // ms, long enough to read "+3 s" with the time below
  // text: the main line, below: a small second line, part: 0 to 1 for a bar
  function say(video, text, { below = "", part = null, time = SHOWN } = {}) {
    ready();
    const { rect } = videos.playerBox(video);
    const top = Math.max(0, rect.top);
    message.replaceChildren(make("div", {}, text));
    if (below) message.append(make("div", { "font-size": "12.5px", "font-weight": "500", color: COLOUR.muted, "font-variant-numeric": "tabular-nums" }, below));
    if (part !== null) {
      const bar = make("div", { height: "4px", "border-radius": "2px", background: COLOUR.line, "margin-top": "7px", width: "140px", overflow: "hidden" });
      bar.append(make("div", { height: "100%", width: `${Math.round(logic.clamp(part, 0, 1) * 100)}%`, background: COLOUR.amber }));
      message.append(bar);
    }
    css(message, {
      display: "block",
      left: `${logic.clamp((Math.max(0, rect.left) + Math.min(innerWidth, rect.right)) / 2, 60, Math.max(60, innerWidth - 60))}px`,
      top: `${logic.clamp(top + Math.min(rect.height * 0.08, 60), 8, Math.max(8, innerHeight - 70))}px`,
      "max-width": `${Math.max(160, Math.min(innerWidth - 16, rect.width - 16))}px`,
    });
    raise();
    clearTimeout(timer);
    timer = setTimeout(hide, time);
  }

  // --- The panel ----------------------------------------------------------------

  const button = (text, click, on) => {
    const b = make("button", {
      font: `600 13px/1.3 ${FONT}`, padding: "7px 11px", border: "0", "border-radius": "9px", cursor: "pointer",
      background: on ? COLOUR.amber : COLOUR.card, color: on ? COLOUR.onAmber : COLOUR.text,
    }, text);
    b.type = "button";
    b.setAttribute("aria-pressed", String(Boolean(on)));
    b.addEventListener("click", click);
    b.addEventListener("focus", () => b.matches(":focus-visible") && css(b, { outline: `2px solid ${COLOUR.amber}`, "outline-offset": "2px" }));
    b.addEventListener("blur", () => b.style.removeProperty("outline"));
    return b;
  };
  const row = (...children) => {
    const r = make("div", { display: "flex", "flex-wrap": "wrap", gap: "6px", "margin-bottom": "10px", "align-items": "center" });
    r.append(...children);
    return r;
  };
  const heading = (text) => make("div", { font: `600 12px/1.4 ${FONT}`, color: COLOUR.muted, margin: "4px 0 6px" }, text);

  function slider(name, rule, value, text, change) {
    const line = make("label", { display: "grid", "grid-template-columns": "92px 1fr 48px", gap: "8px", "align-items": "center", font: `500 13px/1.3 ${FONT}`, margin: "3px 0" });
    const input = make("input", { width: "100%", margin: "0", "accent-color": COLOUR.amber, cursor: "pointer", "min-width": "0" });
    Object.assign(input, { type: "range", min: rule.min, max: rule.max, step: rule.step || 1, value });
    input.dataset.name = name;
    const shown = make("span", { "text-align": "right", color: COLOUR.muted, "font-variant-numeric": "tabular-nums" });
    const print = () => (shown.textContent = `${input.value}${rule.unit}`);
    print();
    input.addEventListener("input", () => {
      print();
      change(Number(input.value));
    });
    input.addEventListener("dblclick", () => {
      input.value = rule.value;
      print();
      change(rule.value);
    });
    line.append(make("span", {}, text), input, shown);
    return line;
  }

  const TABS = ["quality", "speed", "picture"];

  // actions: what main.js lets the panel do, see there.
  function open(video, tab, actions) {
    if (panel && panel.video === video && panel.tab === tab) return close();
    close();
    ready();
    clearTimeout(timer);
    message.style.display = "none";
    const t = actions.text;
    const element = make("div", {
      position: "fixed", width: "320px", "max-width": "calc(100vw - 16px)", "box-sizing": "border-box", padding: "12px 14px", "border-radius": "14px", background: COLOUR.back, color: COLOUR.text,
      border: `1px solid ${COLOUR.line}`, "box-shadow": "0 10px 40px rgba(0, 0, 0, .45)", "pointer-events": "auto", overflow: "auto", font: `14px/1.45 ${FONT}`, "user-select": "none", "color-scheme": "dark",
    });
    element.setAttribute("role", "dialog");
    element.setAttribute("aria-label", "MediaControlLayer");
    const place = () => {
      const { rect } = videos.playerBox(video);
      const top = logic.clamp(rect.top + 12, 8, Math.max(8, innerHeight - 200));
      css(element, {
        top: `${top}px`,
        left: `${logic.clamp(rect.right - 332, 8, Math.max(8, innerWidth - 328))}px`,
        "max-height": `${Math.max(150, Math.min(innerHeight - top - 8, 620))}px`,
      });
    };
    const body = make("div");
    const draw = () => {
      const tabs = row(...TABS.map((name) => button(t(`tab_${name}`), () => {
        panel.tab = name;
        draw();
      }, panel.tab === name)));
      const shut = button("✕", close, false);
      shut.setAttribute("aria-label", t("close"));
      css(shut, { "margin-left": "auto" });
      tabs.append(shut);
      body.replaceChildren(tabs, ...draws[panel.tab](video, actions, draw));
    };
    element.append(body);
    root.append(element);
    panel = { element, video, tab, place };
    draw();
    place();
    raise();
    addEventListener("resize", place);
    return undefined;
  }

  const draws = {
    quality(video, actions, draw) {
      const { text: t } = actions;
      const offer = actions.quality();
      if (!offer) return [make("div", { color: COLOUR.muted }, t("quality_none"))];
      const pickOne = (choice) => () => {
        actions.setQuality(choice);
        draw();
        setTimeout(() => panel && panel.video === video && panel.tab === "quality" && draw(), 1500); // the player needs a moment
      };
      const out = [row(button(t("quality_auto"), pickOne("auto"), offer.auto), ...offer.items.map((item) => button(item.text, pickOne(item), !offer.auto && item.on)))];
      if (offer.now) out.push(make("div", { color: COLOUR.muted, "font-size": "12.5px" }, t("quality_now", offer.now)));
      if (offer.reload) out.push(make("div", { margin: "8px 0", "font-size": "13px" }, t("quality_reload")), row(button(t("reload"), () => location.reload(), true)));
      return out;
    },

    speed(video, actions, draw) {
      const { text: t } = actions;
      const set = (speed) => () => {
        actions.setSpeed(speed);
        draw();
      };
      const now = video.playbackRate;
      const step = actions.settings().speedStep;
      return [
        row(button("−", set(now - step)), make("div", { "min-width": "74px", "text-align": "center", font: `650 19px/1.3 ${FONT}` }, actions.speedText(now)), button("+", set(now + step))),
        row(...[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3].map((speed) => button(actions.speedText(speed), set(speed), Math.abs(now - speed) < 0.001))),
        make("div", { color: COLOUR.muted, "font-size": "12.5px" }, t("speed_site")),
      ];
    },

    picture(video, actions, draw) {
      const { text: t } = actions;
      const now = actions.picture();
      const change = (part) => actions.setPicture({ ...actions.picture(), ...part });
      const redraw = (part) => () => {
        change(part);
        draw();
      };
      const sliders = (names) => names.map((name) => slider(name, logic.PICTURE[name], now[name], t(`picture_${name}`), (value) => change({ [name]: value })));
      return [
        ...sliders(["brightness", "contrast", "saturation", "gamma", "warmth", "hue", "sharpness", "grayscale", "sepia", "invert"]),
        heading(t("picture_bars")),
        row(...logic.FITS.map((fit) => button(t(`fit_${fit}`), redraw({ fit }), now.fit === fit))),
        ...sliders(["zoom", "shiftX", "shiftY"]),
        heading(t("picture_turn")),
        row(
          button(t("turn_right"), redraw({ rotate: (now.rotate + 90) % 360 }), now.rotate !== 0),
          button(t("turn_mirror"), redraw({ mirror: !now.mirror }), now.mirror),
          button(t("turn_flip"), redraw({ flip: !now.flip }), now.flip),
        ),
        row(button(t("picture_reset"), () => {
          actions.setPicture(null);
          draw();
        })),
      ];
    },
  };

  function close() {
    if (!panel) return;
    removeEventListener("resize", panel.place);
    panel.element.remove();
    panel = null;
    hide();
  }

  const owns = (event) => Boolean(host) && event.composedPath().includes(host);

  // A click next to the panel closes it. The click itself still counts.
  addEventListener("pointerdown", (e) => {
    if (panel && !owns(e)) close();
  }, true);

  MCL.ui = { say, open, close, owns, isOpen: () => Boolean(panel), panelVideo: () => panel && panel.video };
})();
