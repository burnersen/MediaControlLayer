// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// Brightness, contrast, zoom, turning and so on, done with styles on the
// video itself. The page's own styles are kept and come back on a reset.
"use strict";

(() => {
  const MCL = (globalThis.MCL = globalThis.MCL || {});
  const { logic, videos } = MCL;
  const SVG = "http://www.w3.org/2000/svg";
  const PROPERTIES = ["filter", "translate", "rotate", "scale", "clip-path", "transform-origin", "transition"];

  const active = new WeakMap(); // video -> { picture, before, css, svg, watch }

  function svgFilter(video, p) {
    const root = video.getRootNode();
    const svg = document.createElementNS(SVG, "svg");
    const add = (parent, name, values) => {
      const element = document.createElementNS(SVG, name);
      for (const [key, value] of Object.entries(values)) element.setAttribute(key, value);
      parent.append(element);
      return element;
    };
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.setAttribute("aria-hidden", "true");
    svg.style.setProperty("position", "absolute", "important"); // display:none would switch the filter off
    const id = `mcl-${Math.random().toString(36).slice(2)}`;
    const filter = add(svg, "filter", { id, x: "0", y: "0", width: "100%", height: "100%", "color-interpolation-filters": "sRGB" });
    if (p.gamma !== 100) {
      const transfer = add(filter, "feComponentTransfer", {});
      for (const channel of ["R", "G", "B"]) add(transfer, `feFunc${channel}`, { type: "gamma", exponent: String(100 / p.gamma) });
    }
    if (p.warmth !== 0) {
      const w = p.warmth / 400; // at most a quarter more red and less blue
      add(filter, "feColorMatrix", { type: "matrix", values: `${1 + w} 0 0 0 0  0 1 0 0 0  0 0 ${1 - w} 0 0  0 0 0 1 0` });
    }
    if (p.sharpness !== 0) {
      const k = p.sharpness / 100;
      add(filter, "feConvolveMatrix", { order: "3", kernelMatrix: `0 ${-k} 0 ${-k} ${1 + 4 * k} ${-k} 0 ${-k} 0`, edgeMode: "duplicate", preserveAlpha: "true" });
    }
    (root instanceof ShadowRoot ? root : document.body || document.documentElement).append(svg);
    return { svg, css: `url("#${id}")` };
  }

  // The size of the picture inside the element (object-fit: contain).
  function contentSize(video, element) {
    const { videoWidth, videoHeight } = video;
    const fit = getComputedStyle(video).objectFit;
    if (!videoWidth || !videoHeight || fit === "cover" || fit === "fill") return element;
    const scale = Math.min(element.width / videoWidth, element.height / videoHeight);
    return { width: videoWidth * scale, height: videoHeight * scale };
  }

  function styles(video, state) {
    const p = state.picture;
    const css = { filter: [logic.pictureFilter(p), state.svg && state.svg.css].filter(Boolean).join(" ") };
    const note = videos.noteOf(video);
    note.frame = null;
    if (!logic.needsGeometry(p)) return css;

    // Measured without our own changes, otherwise they would add up.
    for (const name of ["translate", "rotate", "scale"]) video.style.removeProperty(name);
    const { box, rect } = videos.playerBox(video);
    const own = video.getBoundingClientRect();
    const element = { width: own.width, height: own.height };
    if (!element.width || !element.height) return css;
    const area = {
      width: rect.width,
      height: rect.height,
      offsetX: (rect.left + rect.right - own.left - own.right) / 2,
      offsetY: (rect.top + rect.bottom - own.top - own.bottom) / 2,
    };
    const g = logic.geometry(p, element, contentSize(video, element), area);
    css.translate = `${g.translate[0]}px ${g.translate[1]}px`;
    css.rotate = `${p.rotate}deg`;
    css.scale = `${g.scale[0]} ${g.scale[1]}`;
    css["transform-origin"] = "50% 50%";
    css.transition = "none"; // a page's own transition would make it swim
    css["clip-path"] = `inset(${g.clip.top}px ${g.clip.right}px ${g.clip.bottom}px ${g.clip.left}px)`;

    note.box = box;
    note.frame = () => {
      if (box !== video) return box.getBoundingClientRect();
      const r = video.getBoundingClientRect();
      const x = (r.left + r.right) / 2 - g.translate[0];
      const y = (r.top + r.bottom) / 2 - g.translate[1];
      return new DOMRect(x - area.width / 2, y - area.height / 2, area.width, area.height);
    };
    return css;
  }

  function write(video, state) {
    state.css = styles(video, state);
    for (const [name, value] of Object.entries(state.css)) if (value) video.style.setProperty(name, value, "important");
    for (const name of PROPERTIES) if (!state.css[name]) restore(video, state, name);
    state.seen = video.style.filter + video.style.scale;
  }

  function restore(video, state, name) {
    const [value, priority] = state.before[name];
    if (value) video.style.setProperty(name, value, priority);
    else video.style.removeProperty(name);
  }

  function clear(video) {
    const state = active.get(video);
    if (!state) return;
    state.watch.disconnect();
    if (state.svg) state.svg.svg.remove();
    for (const name of PROPERTIES) restore(video, state, name);
    videos.noteOf(video).frame = null;
    active.delete(video);
  }

  function apply(video, wanted) {
    const picture = logic.cleanPicture(wanted);
    if (!logic.pictureChanges(picture)) return clear(video);
    let state = active.get(video);
    if (!state) {
      const before = Object.fromEntries(PROPERTIES.map((name) => [name, [video.style.getPropertyValue(name), video.style.getPropertyPriority(name)]]));
      state = { before, svg: null, watch: null };
      state.watch = new ResizeObserver(() => refresh(video));
      active.set(video, state);
      state.picture = picture;
      state.watch.observe(video);
      if (video.parentElement) state.watch.observe(video.parentElement);
    }
    state.picture = picture;
    if (state.svg) state.svg.svg.remove();
    state.svg = logic.needsSvg(picture) ? svgFilter(video, picture) : null;
    write(video, state);
    return undefined;
  }

  function refresh(video) {
    const state = active.get(video);
    if (state && video.isConnected) write(video, state);
  }

  // Pages built with a framework sometimes write the whole style again.
  function keep(video) {
    const state = active.get(video);
    if (!state) return;
    if (video.style.filter + video.style.scale !== state.seen || (state.svg && !state.svg.svg.isConnected)) apply(video, state.picture);
  }

  MCL.picture = { apply, refresh, keep, of: (video) => logic.cleanPicture(active.get(video)?.picture) };
})();
