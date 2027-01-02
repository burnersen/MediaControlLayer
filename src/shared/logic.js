// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// The thinking without a browser: numbers in, numbers out. Everything here is
// covered by tests/logic_check.js.
"use strict";

(() => {
  const MCL = (globalThis.MCL = globalThis.MCL || {});

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  // A jump never lands exactly on the end: that would finish the video and,
  // on many sites, start the next one.
  const END_GAP = 0.1;
  function jumpTarget(now, delta, start, end) {
    if (!(end > start)) return Math.max(0, now + delta);
    return clamp(now + delta, start, Math.max(start, end - END_GAP));
  }

  function formatTime(seconds) {
    if (!Number.isFinite(seconds)) return "";
    const s = Math.max(0, Math.floor(seconds));
    const two = (n) => String(n).padStart(2, "0");
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
  }

  // Hundredths too, for going picture by picture.
  function formatExact(seconds, language) {
    if (!Number.isFinite(seconds)) return "";
    const hundredths = Math.max(0, Math.floor(seconds * 100 + 0.001));
    return `${formatTime(Math.floor(hundredths / 100))}${language === "de" ? "," : "."}${String(hundredths % 100).padStart(2, "0")}`;
  }

  function formatNumber(value, language, digits) {
    const text = Number(value.toFixed(digits)).toString();
    return language === "de" ? text.replace(".", ",") : text;
  }

  // 1.0000000000000002 after many small steps must not show up anywhere.
  const roundSpeed = (speed) => clamp(Math.round(speed * 100) / 100, 0.1, 16);

  // Each press of the same key is one step faster, up to the last one.
  const SHUTTLE = [1, 2, 4, 8];
  const faster = (speed) => SHUTTLE.find((step) => step > speed + 0.001) ?? SHUTTLE.at(-1);

  // How long one picture lasts, from the starts of a few that followed each
  // other. Files round these times, so a usual rate close by is taken instead.
  const RATES = [24000 / 1001, 24, 25, 30000 / 1001, 30, 48, 50, 60000 / 1001, 60, 120];
  function frameLength(starts) {
    const gaps = starts.slice(1).map((time, i) => time - starts[i]).filter((gap) => gap > 0.002);
    if (!gaps.length) return 0;
    const whole = starts.at(-1) - starts[0];
    const length = whole / Math.round(whole / Math.min(...gaps)); // some may be missing
    const usual = RATES.map((rate) => 1 / rate).reduce((a, b) => (Math.abs(b - length) < Math.abs(a - length) ? b : a));
    return Math.abs(usual - length) < length * 0.02 ? usual : length;
  }

  // The start of the picture shown at a time, from the start of a later one.
  // Pictures in between may have been missed. The 0.03 is for rounded times.
  const frameStart = (time, later, length) => later - Math.ceil((later - time) / length - 0.03) * length;

  // A name every system takes: "Film 1-02-03.45.png".
  function pictureName(title, seconds, ending) {
    const name = String(title || "").replace(/[\\/:*?"<>|~%\p{Cc}\p{Cf}]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80).replace(/^[. ]+|[. ]+$/g, "");
    return `${name || "Video"} ${formatExact(seconds, "en").replaceAll(":", "-") || "0"}.${ending}`;
  }

  // 1920x800 is what people call 1080p. Upright videos count by their width.
  function nominalHeight(width, height) {
    if (!height) return 0;
    if (!width) return height;
    if (height > width) return width;
    const byWidth = Math.round((width * 9) / 16);
    const known = [144, 240, 360, 480, 540, 720, 1080, 1440, 2160, 4320];
    const near = known.find((h) => Math.abs(h - byWidth) <= h * 0.03);
    return near && near > height ? near : height;
  }

  // The wanted quality, else the next lower one, else the lowest there is.
  // Of two with the same size the one with more data wins.
  function pickLevel(levels, want) {
    if (want === "auto") return null;
    const named = levels.map((level) => ({ level, name: nominalHeight(level.width, level.height) })).filter(({ name }) => name > 0);
    if (!named.length) return null;
    const fitting = named.filter(({ name }) => name <= want);
    const upwards = fitting.length > 0;
    return (upwards ? fitting : named).reduce((best, next) => {
      if (next.name !== best.name) return next.name > best.name === upwards ? next : best;
      return (next.level.bitrate || 0) > (best.level.bitrate || 0) ? next : best;
    }).level;
  }

  // "www.example.org" and "m.example.org" are one site for the user.
  function siteName(url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === "file:") return "file";
      if (!/^https?:$/.test(parsed.protocol)) return "";
      return parsed.hostname.replace(/^(www|m)\./, "");
    } catch {
      return "";
    }
  }

  // Parts of an address that change without another video being meant.
  const NOISE = /^(utm_.*|fbclid|gclid|si|pp|t|start|time_continue|list|index|ab_channel|feature|ref|ref_src)$/i;
  function cleanAddress(url) {
    try {
      const parsed = new URL(url);
      for (const name of [...parsed.searchParams.keys()]) if (NOISE.test(name)) parsed.searchParams.delete(name);
      parsed.searchParams.sort();
      return parsed.origin + parsed.pathname + parsed.search;
    } catch {
      return "";
    }
  }

  // The address names a place in the video itself: then nothing is resumed.
  const hasStartTime = (url) => /[?&#](t|start|time_continue)=\d/i.test(url);

  // cyrb53, a public domain hash by bryc. Positions are stored under a number,
  // so the storage never becomes a list of the videos somebody watched.
  function hash(text) {
    let a = 0xdeadbeef;
    let b = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      a = Math.imul(a ^ c, 2654435761);
      b = Math.imul(b ^ c, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }

  // The length belongs to the key: episodes of a series often share one page
  // address, and an advert in the same player must not get the film's place.
  const positionKey = (url, duration) => hash(`${cleanAddress(url)}|${Math.round(duration)}`);

  // --- Picture ---------------------------------------------------------------

  const PICTURE = {
    brightness: { min: 0, max: 300, value: 100, unit: "%" },
    contrast: { min: 0, max: 300, value: 100, unit: "%" },
    saturation: { min: 0, max: 300, value: 100, unit: "%" },
    gamma: { min: 30, max: 300, value: 100, unit: "%" },
    warmth: { min: -100, max: 100, value: 0, unit: "" },
    hue: { min: -180, max: 180, value: 0, unit: "°" },
    grayscale: { min: 0, max: 100, value: 0, unit: "%" },
    sepia: { min: 0, max: 100, value: 0, unit: "%" },
    invert: { min: 0, max: 100, value: 0, unit: "%" },
    zoom: { min: 50, max: 400, value: 100, unit: "%" },
    shiftX: { min: -100, max: 100, value: 0, unit: "%" },
    shiftY: { min: -100, max: 100, value: 0, unit: "%" },
  };
  const FITS = ["normal", "crop", "stretch"];

  function cleanPicture(stored) {
    const from = stored && typeof stored === "object" ? stored : {};
    const out = {};
    for (const [name, rule] of Object.entries(PICTURE)) {
      out[name] = Number.isFinite(from[name]) ? clamp(from[name], rule.min, rule.max) : rule.value;
    }
    out.rotate = [0, 90, 180, 270].includes(from.rotate) ? from.rotate : 0;
    out.mirror = from.mirror === true;
    out.flip = from.flip === true;
    out.fit = FITS.includes(from.fit) ? from.fit : "normal";
    return out;
  }

  // Only what differs from the normal picture, null when nothing does.
  function pictureChanges(picture) {
    const normal = cleanPicture(null);
    const changed = Object.entries(picture).filter(([name, value]) => name in normal && normal[name] !== value);
    return changed.length ? Object.fromEntries(changed) : null;
  }

  // The part plain CSS can do. Gamma and warmth need an SVG filter.
  function pictureFilter(p) {
    const parts = [];
    if (p.brightness !== 100) parts.push(`brightness(${p.brightness}%)`);
    if (p.contrast !== 100) parts.push(`contrast(${p.contrast}%)`);
    if (p.saturation !== 100) parts.push(`saturate(${p.saturation}%)`);
    if (p.hue !== 0) parts.push(`hue-rotate(${p.hue}deg)`);
    if (p.grayscale !== 0) parts.push(`grayscale(${p.grayscale}%)`);
    if (p.sepia !== 0) parts.push(`sepia(${p.sepia}%)`);
    if (p.invert !== 0) parts.push(`invert(${p.invert}%)`);
    return parts.join(" ");
  }
  const needsSvg = (p) => p.gamma !== 100 || p.warmth !== 0;
  const needsGeometry = (p) => p.zoom !== 100 || p.shiftX !== 0 || p.shiftY !== 0 || p.rotate !== 0 || p.mirror || p.flip || p.fit !== "normal";

  // Where the picture has to go. box: the player's area with the offset of its
  // centre from the centre of the video element; element: the element's size;
  // content: the size of the picture inside the element. Returns the values of
  // the CSS properties translate, rotate and scale, and a clip so a zoomed
  // picture never covers the page around the player.
  function geometry(p, element, content, box) {
    const turned = p.rotate === 90 || p.rotate === 270;
    const shownW = turned ? content.height : content.width;
    const shownH = turned ? content.width : content.height;
    let outerX = 1;
    let outerY = 1;
    if (p.fit === "stretch") {
      outerX = box.width / shownW;
      outerY = box.height / shownH;
    } else if (p.fit === "crop") {
      outerX = outerY = Math.max(box.width / shownW, box.height / shownH);
    } else if (turned) {
      outerX = outerY = Math.min(box.width / shownW, box.height / shownH);
    }
    const zoom = p.zoom / 100;
    const scaleX = (turned ? outerY : outerX) * zoom * (p.mirror ? -1 : 1);
    const scaleY = (turned ? outerX : outerY) * zoom * (p.flip ? -1 : 1);
    const centred = p.fit !== "normal" || turned;
    const moveX = (centred ? box.offsetX : 0) + (p.shiftX / 100) * (box.width / 2);
    const moveY = (centred ? box.offsetY : 0) + (p.shiftY / 100) * (box.height / 2);

    const angle = (-p.rotate * Math.PI) / 180;
    const cos = Math.round(Math.cos(angle));
    const sin = Math.round(Math.sin(angle));
    const xs = [];
    const ys = [];
    for (const cx of [-1, 1]) {
      for (const cy of [-1, 1]) {
        const x = box.offsetX + (cx * box.width) / 2 - moveX;
        const y = box.offsetY + (cy * box.height) / 2 - moveY;
        xs.push((x * cos - y * sin) / scaleX);
        ys.push((x * sin + y * cos) / scaleY);
      }
    }
    const edge = (value) => Math.max(0, Math.round(value * 100) / 100);
    return {
      translate: [moveX, moveY],
      scale: [scaleX, scaleY],
      clip: {
        top: edge(Math.min(...ys) + element.height / 2),
        right: edge(element.width / 2 - Math.max(...xs)),
        bottom: edge(element.height / 2 - Math.max(...ys)),
        left: edge(Math.min(...xs) + element.width / 2),
      },
    };
  }

  // --- Which video is meant ----------------------------------------------------

  // v: what is known about one video. Small silent loops are decoration.
  const isDecoration = (v) => !v.fullscreen && !v.touched && v.muted && v.loop && !v.controls;
  const isUsed = (v) => v.fullscreen || (v.visible > 0 && v.touched) || (v.playing && !v.muted) || (v.visible >= 0.5 && v.share >= 0.15);
  // Arrow up and down and the space bar scroll the page, so they need more:
  // a video in use that is in view, and no click elsewhere since.
  const takesScrollKeys = (v) => v.fullscreen || (v.visible >= 0.5 && !v.left && (v.touched || (v.playing && !v.muted)));

  function score(v) {
    return (v.fullscreen ? 1000 : 0) + (v.touched ? 100 : 0) + (v.playing && !v.muted ? 50 : 0) + (v.playing ? 10 : 0) + (v.visible > 0 ? 5 : 0) + v.share * 10;
  }

  MCL.logic = {
    clamp, jumpTarget, formatTime, formatExact, formatNumber, pictureName, faster, frameLength, frameStart, roundSpeed, pickLevel, nominalHeight, siteName, cleanAddress, hasStartTime, hash, positionKey,
    PICTURE, FITS, cleanPicture, pictureChanges, pictureFilter, needsSvg, needsGeometry, geometry, isDecoration, isUsed, takesScrollKeys, score,
  };
})();
