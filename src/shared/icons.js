// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// The small line drawings of the buttons, drawn for this extension. Built
// piece by piece, because pages may forbid HTML put together from text.
"use strict";

(() => {
  const MCL = (globalThis.MCL = globalThis.MCL || {});
  const SVG = "http://www.w3.org/2000/svg";

  // Each one on a field of 24 by 24. "*" in front: filled instead of a line.
  const PATHS = {
    quality: ["M6 5h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3z", "M7.5 9.5v5M10.5 9.5v5M7.5 12h3M14 9.5v5h1a2.5 2.5 0 0 0 0-5z"],
    speed: ["M5 18a8.5 8.5 0 1 1 14 0", "M12 14l4-5", "*M12 12.6a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8z"],
    picture: ["M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z", "M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"],
    colour: ["M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"],
    effects: ["M11 4l1.8 4.7 4.7 1.8-4.7 1.8L11 17l-1.8-4.7-4.7-1.8 4.7-1.8z", "M18 16v4M16 18h4"],
    frame: ["M7 3v14h14M3 7h14v14"],
    turn: ["M19 12a7 7 0 1 1-2-5", "M19 3v5h-5"],
    mirror: ["M12 4v16M9 8l-5 8h5zM15 8l5 8h-5z"],
    flip: ["M4 12h16M8 9l8-5v5zM8 15l8 5v-5z"],
    undo: ["M5 5v5h5", "M5.5 10A7 7 0 1 1 5 14"],
    close: ["M7 7l10 10M17 7 7 17"],
    check: ["M5 12.5l4.5 4.5L19 7.5"],
    forward: ["*M5 6l7 6-7 6zM13 6l7 6-7 6z"],
    back: ["*M19 6l-7 6 7 6zM11 6l-7 6 7 6z"],
    play: ["*M8 5.5l11 6.5-11 6.5z"],
    pause: ["M9 6v12M15 6v12"],
    sound: ["M4 10v4h4l5 4V6L8 10z", "M16.5 9a4 4 0 0 1 0 6"],
    muted: ["M4 10v4h4l5 4V6L8 10z", "M16.5 9.5l4 5M20.5 9.5l-4 5"],
    camera: ["M5 7h3l1.5-2.5h5L16 7h3a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z", "M12 9.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"],
    loop: ["M17 3l3 3-3 3", "M20 6H8a4 4 0 0 0-4 4v1", "M7 21l-3-3 3-3", "M4 18h12a4 4 0 0 0 4-4v-1"],
    keys: ["M6 6h12a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3z", "M7 10h.01M11 10h.01M15 10h.01M8 14h8"],
    settings: ["M4 8h9M17 8h3M4 16h3M11 16h9", "M15 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM9 14a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"],
    remember: ["M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z"],
    language: ["M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z", "M3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17"],
  };

  function make(name, size = 18) {
    const element = (tag, values) => {
      const e = document.createElementNS(SVG, tag);
      for (const [key, value] of Object.entries(values)) e.setAttribute(key, value);
      return e;
    };
    const svg = element("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" });
    svg.style.setProperty("flex", "none");
    svg.style.setProperty("display", "block");
    for (const path of PATHS[name] || []) {
      svg.append(element("path", path[0] === "*" ? { d: path.slice(1), fill: "currentColor" } : { d: path }));
    }
    return svg;
  }

  MCL.icons = { PATHS, make };
})();
