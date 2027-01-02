// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// Everything the extension shows on a page: the short message on the video
// ("+10 s"), the panel for quality, speed and picture, and the overview of
// the keys. It lives in a hidden part of its own in the browser's top layer,
// so no page can style it or cover it, also not in fullscreen.
"use strict";

(() => {
  const MCL = (globalThis.MCL = globalThis.MCL || {});
  const { logic, videos, icons, parts } = MCL;
  const { COLOUR, FONT, css, make, button, grid, small, group, bar, slider, key } = parts;

  let host = null;
  let root = null;
  let message = null;
  let panel = null; // { element, video, tab, place, closed }
  let timer = 0;

  function ready() {
    if (host && host.isConnected) return;
    close(); // a page that builds itself anew may have thrown the old one away
    host = document.createElement("mcl-layer");
    for (const [name, value] of Object.entries({
      all: "initial", position: "fixed", inset: "0", width: "100%", height: "100%", margin: "0", padding: "0", border: "0", background: "transparent",
      overflow: "visible", "pointer-events": "none", "z-index": "2147483647", "max-width": "none", "max-height": "none",
    })) host.style.setProperty(name, value, "important");
    host.setAttribute("popover", "manual");
    root = host.attachShadow({ mode: "open" });
    message = make("div", {
      position: "fixed", transform: "translateX(-50%)", display: "none", padding: "10px 18px 12px", "border-radius": "18px", background: COLOUR.back, color: COLOUR.text, border: COLOUR.edge,
      "box-shadow": "0 10px 30px rgba(5, 10, 25, .4)", font: `650 19px/1.35 ${FONT}`, "text-align": "center", "white-space": "pre-line", "pointer-events": "none", "box-sizing": "border-box",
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

  MCL.listen(document, "fullscreenchange", () => {
    if (panel || (message && message.style.display !== "none")) raise();
    if (panel) panel.place();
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

  const SHOWN = 1100; // ms, long enough to read "+10 s" with the time below
  // text: the main line, icon: a drawing before it, below: a small second
  // line, part: 0 to 1 for a bar, ends: what stands left and right of the bar
  function say(video, text, { icon = "", below = "", part = null, ends = null, time = SHOWN } = {}) {
    ready();
    const { rect } = videos.playerBox(video);
    const top = Math.max(0, rect.top);
    const drawing = icon && css(icons.make(icon, 21), { color: COLOUR.amber });
    message.replaceChildren(make("div", { display: "flex", "align-items": "center", "justify-content": "center", gap: "8px" }, drawing || null, make("span", {}, text)));
    const quiet = { "font-size": "12.5px", "font-weight": "500", color: COLOUR.muted, "font-variant-numeric": "tabular-nums" };
    if (below) message.append(make("div", quiet, below));
    if (part !== null) {
      const [left, right] = ends || [];
      message.append(make("div", { ...quiet, display: "flex", "align-items": "center", "justify-content": "center", gap: "10px", "margin-top": "5px" },
        left && make("span", {}, left), bar(part, "130px"), right && make("span", {}, right)));
    }
    css(message, {
      display: "block",
      left: `${logic.clamp((Math.max(0, rect.left) + Math.min(innerWidth, rect.right)) / 2, 60, Math.max(60, innerWidth - 60))}px`,
      top: `${logic.clamp(top + Math.min(rect.height * 0.08, 60), 8, Math.max(8, innerHeight - 80))}px`,
      "max-width": `${Math.max(160, Math.min(innerWidth - 16, rect.width - 16))}px`,
    });
    raise();
    clearTimeout(timer);
    timer = setTimeout(hide, time);
  }

  // --- The panel ----------------------------------------------------------------

  const TABS = ["quality", "speed", "picture"];
  const WIDTH = 372; // px

  function begin(video, tab, element, place) {
    close();
    ready();
    clearTimeout(timer);
    message.style.display = "none";
    element.setAttribute("role", "dialog");
    css(element, {
      position: "fixed", "box-sizing": "border-box", "border-radius": "20px", background: COLOUR.back, color: COLOUR.text, border: COLOUR.edge, "box-shadow": "0 18px 50px rgba(5, 10, 25, .5)",
      "pointer-events": "auto", font: `14px/1.45 ${FONT}`, "user-select": "none", "color-scheme": "dark",
    });
    root.append(element);
    panel = { element, video, tab, place, closed: [] };
    addEventListener("resize", place);
  }

  // actions: what main.js lets the panel do, see there.
  function open(video, tab, actions) {
    if (isOpen() && panel.video === video && panel.tab === tab) return close();
    const t = actions.text;
    const head = make("div", { display: "flex", "align-items": "center", gap: "8px", "margin-bottom": "10px" });
    const body = make("div", { overflow: "auto", "overscroll-behavior": "contain", "min-height": "0", "scrollbar-width": "thin", "scrollbar-color": "rgba(255, 255, 255, .3) transparent" });
    const foot = make("div", { flex: "none" }); // stays in sight while the rest scrolls
    const element = make("div", { display: "flex", "flex-direction": "column", width: `${WIDTH}px`, "max-width": "calc(100vw - 16px)", padding: "12px", overflow: "hidden" }, head, body, foot);
    element.setAttribute("aria-label", "MediaControlLayer");
    const place = () => {
      const { rect } = videos.playerBox(video);
      const top = logic.clamp(rect.top + 12, 8, Math.max(8, innerHeight - 200));
      css(element, {
        top: `${top}px`,
        left: `${logic.clamp(rect.right - WIDTH - 12, 8, Math.max(8, innerWidth - WIDTH - 8))}px`,
        "max-height": `${Math.max(150, Math.min(innerHeight - top - 8, 760))}px`,
      });
    };
    const draw = () => {
      // The buttons are made anew: whoever uses the keyboard stays where they were.
      const all = () => [...element.querySelectorAll("button, input")];
      const focus = all().indexOf(root.activeElement);
      const scroll = body.scrollTop;
      const tabs = make("div", { display: "flex", flex: "1", "min-width": "0", background: COLOUR.trough, "border-radius": "13px", padding: "4px" },
        ...TABS.map((name) => button("tab", { text: t(`tab_${name}`), icon: name, on: panel.tab === name }, () => {
          if (!isOpen()) return;
          panel.tab = name;
          body.scrollTop = 0;
          draw();
        })));
      head.replaceChildren(tabs, button("round", { icon: "close", name: t("close") }, close));
      body.replaceChildren(...draws[panel.tab](video, actions, draw));
      foot.replaceChildren(...(panel.tab === "picture" ? [button("quiet", { text: t("picture_reset"), icon: "undo" }, () => {
        actions.setPicture(null);
        draw();
      })] : []));
      body.scrollTop = scroll;
      if (focus >= 0) all()[focus]?.focus();
    };
    begin(video, tab, element, place);
    draw();
    place();
    raise();
    return undefined;
  }

  const SIZES = { 4320: "8K", 2160: "4K", 1440: "QHD", 1080: "Full HD", 720: "HD" };
  const draws = {
    quality(video, actions, draw) {
      const { text: t } = actions;
      const offer = actions.quality();
      if (!offer) return [small(t("quality_none"), { padding: "4px 6px 8px" })];
      const pickOne = (choice) => () => {
        actions.setQuality(choice);
        draw();
        setTimeout(() => panel && panel.video === video && panel.tab === "quality" && draw(), 1500); // the player needs a moment
      };
      const line = (text, on, tag, hint, choice) => button("row", {
        text, on,
        parts: [
          tag && make("span", { font: `750 10px/1.3 ${FONT}`, padding: "2px 6px", "border-radius": "5px", background: on ? COLOUR.amber : COLOUR.line, color: on ? COLOUR.onAmber : COLOUR.text }, tag),
          make("span", { "margin-left": "auto", "font-size": "12px", "font-weight": "500", color: on ? COLOUR.bright : COLOUR.muted }, hint),
          on ? icons.make("check", 17) : null,
        ],
      }, pickOne(choice));
      const out = [make("div", { display: "grid", gap: "5px" },
        line(t("quality_auto"), offer.auto, "", t("quality_auto_hint"), "auto"),
        ...offer.items.map((item) => line(item.text, !offer.auto && item.on, SIZES[item.name], item.text === offer.now ? t("quality_playing") : "", item)))];
      if (offer.now && !offer.items.some((item) => item.text === offer.now)) out.push(small(t("quality_now", offer.now), { padding: "8px 6px 2px" }));
      if (offer.reload) out.push(make("div", { margin: "10px 6px 8px", "font-size": "13px" }, t("quality_reload")), grid(1, button("chip", { text: t("reload"), icon: "turn", on: true }, () => location.reload())));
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
      const large = (text, name, speed) => css(button("round", { text, name }, set(speed)), { width: "46px", height: "46px", "font-size": "23px", "font-weight": "500" });
      const number = make("div", { font: `700 38px/1.2 ${FONT}`, "font-variant-numeric": "tabular-nums" }, actions.speedText(now).replace("×", ""), make("span", { "font-size": "23px", color: COLOUR.bright, "margin-left": "3px" }, "×"));
      return [
        make("div", { display: "flex", "align-items": "center", "justify-content": "space-between", padding: "4px 22px 12px" }, large("−", t("key_slower"), now - step), number, large("+", t("key_faster"), now + step)),
        grid(5, ...[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 3].map((speed) => button("chip", { text: actions.speedText(speed), on: Math.abs(now - speed) < 0.001 }, set(speed)))),
        small(t("speed_site"), { "text-align": "center", padding: "2px 0 4px" }),
      ];
    },

    picture(video, actions, draw) {
      const { text: t } = actions;
      const now = actions.picture();
      const change = (part) => actions.setPicture({ ...actions.picture(), ...part });
      const redraw = (part) => () => {
        change(part());
        draw();
      };
      const sliders = (...names) => names.map((name) => slider(name, logic.PICTURE[name], now[name], t(`picture_${name}`), (value) => change({ [name]: value })));
      return [
        group("picture", t("picture_light"), ...sliders("brightness", "contrast", "gamma")),
        group("colour", t("picture_colour"), ...sliders("saturation", "warmth", "hue")),
        group("effects", t("picture_effects"), ...sliders("grayscale", "sepia", "invert")),
        group("frame", t("picture_frame"),
          small(t("picture_bars")),
          grid(3, ...logic.FITS.map((fit) => button("chip", { text: t(`fit_${fit}`), on: now.fit === fit }, redraw(() => ({ fit }))))),
          ...sliders("zoom", "shiftX", "shiftY")),
        grid(3,
          button("chip", { text: t("turn_right"), icon: "turn", on: now.rotate !== 0 }, redraw(() => ({ rotate: (actions.picture().rotate + 90) % 360 }))),
          button("chip", { text: t("turn_mirror"), icon: "mirror", on: now.mirror }, redraw(() => ({ mirror: !actions.picture().mirror }))),
          button("chip", { text: t("turn_flip"), icon: "flip", on: now.flip }, redraw(() => ({ flip: !actions.picture().flip })))),
      ];
    },
  };

  // --- The overview of the keys ------------------------------------------------------

  const READ = 8000; // ms until it goes away by itself
  const ICONS = { group_jump: "forward", group_play: "sound", group_speed: "speed", group_more: "settings", group_picture: "picture" };

  // groups: from keys.overview(), so it always shows the keys as they are set.
  function overview(video, groups, t, closed) {
    if (isOpen() && panel.tab === "keys") return close();
    const columns = [0, 1].map(() => ({ element: make("div", { "min-width": "0" }), size: 0 }));
    for (const { title, rows } of groups) {
      const lines = rows.map((row) => {
        const shown = row.keys.map((part) => (part.key ? key(part.key) : make("span", { color: COLOUR.muted, "font-size": "12px" }, part.text)));
        return make("div", { display: "flex", "align-items": "center", "justify-content": "space-between", gap: "8px", "min-height": "32px", font: `500 13.5px/1.3 ${FONT}` },
          make("span", { "min-width": "0" }, row.text), make("span", { display: "flex", "align-items": "center", gap: "4px", "flex-wrap": "wrap", "justify-content": "flex-end" }, ...shown));
      });
      // Always into the shorter column, whatever the user has set.
      const column = columns[1].size < columns[0].size ? columns[1] : columns[0];
      column.element.append(group(ICONS[title] || "keys", t(title), ...lines));
      column.size += rows.length + 1.5;
    }
    const clock = make("div", { height: "100%", width: "100%", "border-radius": "2px", background: COLOUR.amber });
    const narrow = innerWidth < 560;
    const element = make("div", { width: `${narrow ? 340 : 640}px`, padding: "16px 18px 14px", overflow: "auto", "overscroll-behavior": "contain", "scrollbar-width": "thin" },
      make("div", { display: "flex", "align-items": "center", gap: "10px", "margin-bottom": "12px" }, icons.make("keys", 22), make("span", { font: `700 18px/1.3 ${FONT}` }, t("overview_title")),
        make("span", { "margin-left": "auto", color: COLOUR.muted, "font-size": "12.5px", "text-align": "right" }, t("overview_close"))),
      make("div", { display: "grid", "grid-template-columns": narrow ? "minmax(0, 1fr)" : "repeat(2, minmax(0, 1fr))", "column-gap": "10px", "align-items": "start" }, ...columns.map((c) => c.element)),
      make("div", { height: "4px", "border-radius": "2px", background: COLOUR.line, overflow: "hidden", "margin-top": "4px" }, clock));
    element.setAttribute("aria-label", t("overview_title"));
    const place = () => {
      // On a small player everything gets smaller instead of being cut off.
      css(element, { zoom: "1", "max-height": "none", left: "0", top: "0" });
      const size = element.getBoundingClientRect();
      const zoom = logic.clamp(Math.min((innerWidth - 16) / size.width, (innerHeight - 16) / size.height), 0.6, 1);
      const { rect } = videos.playerBox(video);
      const [width, height] = [size.width * zoom, Math.min(size.height * zoom, innerHeight - 16)];
      const at = (from, to, own, all) => Math.max(8, Math.min((Math.max(0, from) + Math.min(all, to) - own) / 2, all - own - 8));
      css(element, { zoom: String(zoom), "max-height": `${(innerHeight - 16) / zoom}px`, left: `${at(rect.left, rect.right, width, innerWidth) / zoom}px`, top: `${at(rect.top, rect.bottom, height, innerHeight) / zoom}px` });
    };
    begin(video, "keys", element, place);
    // A click anywhere closes it and does nothing else: the page does not get it.
    const shield = make("div", { position: "fixed", inset: "0", "pointer-events": "auto" });
    element.before(shield);
    for (const area of [shield, element]) area.addEventListener("click", close);
    const end = setTimeout(close, READ);
    panel.closed.push(() => shield.remove(), () => clearTimeout(end), closed);
    place();
    raise();
    clock.animate?.([{ width: "100%" }, { width: "0%" }], { duration: READ, fill: "forwards" });
    return undefined;
  }

  // ------------------------------------------------------------------------------------

  function close() {
    if (!panel) return;
    const old = panel;
    panel = null;
    removeEventListener("resize", old.place);
    old.element.remove();
    for (const done of old.closed) done();
    hide();
  }

  // Thrown away together with its page part, it does not count as open.
  function isOpen() {
    if (panel && !(host && host.isConnected)) close();
    return Boolean(panel);
  }

  const owns = (event) => Boolean(host) && event.composedPath().includes(host);

  // A click next to the panel closes it. The click itself still counts.
  MCL.listen(window, "pointerdown", (e) => {
    if (panel && !owns(e)) close();
  }, true);

  MCL.ui = { say, hide, open, overview, close, owns, isOpen, showsKeys: () => isOpen() && panel.tab === "keys" };
})();
