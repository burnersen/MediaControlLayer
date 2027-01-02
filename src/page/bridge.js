// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// Runs in the page's own world, before the page's scripts, because a player
// can only be talked to from there. It does three things:
//   1. tells the extension about hidden parts of a page (shadow roots),
//   2. finds the player behind a video and its list of qualities,
//   3. trims the stream's list when the player offers no way to choose.
// It never sends anything anywhere and leaves no trace when nothing is asked.
//
// Question and answer are events: "mcl-ask" on the video, "mcl-tell" on the
// window, both with JSON text, both within the same call. Objects would be
// refused by Firefox between the two worlds.
"use strict";

(() => {
  // shared/logic.js and playlist.js ran just before; the page never sees them.
  const MCL = globalThis.MCL;
  delete globalThis.MCL;
  if (!MCL || globalThis[Symbol.for("MediaControlLayer")]) return;
  Object.defineProperty(globalThis, Symbol.for("MediaControlLayer"), { value: true });

  const { playlist, logic } = MCL;
  let want = "auto"; // the wanted height, told by the extension
  let lastLevels = []; // from the last stream list this frame has loaded

  const tries = (work, otherwise) => {
    try {
      const value = work();
      return value === undefined ? otherwise : value;
    } catch {
      return otherwise; // a player in an odd state is the same as no player
    }
  };

  // --- 1. Hidden parts -----------------------------------------------------------

  const attachShadow = Element.prototype.attachShadow;
  Element.prototype.attachShadow = new Proxy(attachShadow, {
    apply(target, host, args) {
      const root = Reflect.apply(target, host, args);
      tries(() => {
        root.addEventListener("mcl-ask", answer, true);
        host.dispatchEvent(new CustomEvent("mcl-shadow", { bubbles: true, composed: true }));
      });
      return root;
    },
  });

  // --- 2. Players ------------------------------------------------------------------

  const engines = new WeakMap(); // video -> { kind, player }, caught while a player starts

  // Calls found(value) when the page sets or uses window[name], until found
  // returns the value the page gets from then on. Null means "not complete
  // yet": some libraries set an empty object first and fill it later.
  function whenSet(name, found) {
    if (name in globalThis) return;
    let value;
    const seen = new WeakMap();
    const known = (next) => {
      if (!next || (typeof next !== "object" && typeof next !== "function")) return next;
      if (!seen.has(next)) {
        const mine = tries(() => found(next), null);
        if (!mine) return next;
        seen.set(next, mine).set(mine, mine);
      }
      return seen.get(next);
    };
    const define = (enumerable) => Object.defineProperty(globalThis, name, {
      configurable: true,
      enumerable,
      get: () => known(value),
      set(next) {
        value = next;
        define(true);
      },
    });
    define(false);
  }

  function after(owner, method, seen) {
    const original = owner && owner[method];
    if (typeof original !== "function") return;
    owner[method] = new Proxy(original, {
      apply(target, self, args) {
        const result = Reflect.apply(target, self, args);
        tries(() => seen(self, args, result));
        return result;
      },
    });
  }

  const isVideo = (thing) => thing instanceof HTMLVideoElement;

  whenSet("Hls", (Hls) => {
    after(Hls.prototype, "attachMedia", (hls, [media]) => {
      const video = isVideo(media) ? media : media && media.media;
      if (isVideo(video)) engines.set(video, { kind: "hls", player: hls });
    });
    return Hls;
  });

  whenSet("dashjs", (dashjs) => {
    const factory = dashjs.MediaPlayer;
    if (typeof factory !== "function") return null;
    const wrapped = new Proxy(factory, {
      apply(target, self, args) {
        const made = Reflect.apply(target, self, args);
        after(made, "create", (_self, _args, player) => {
          after(player, "initialize", (_p, [video]) => isVideo(video) && engines.set(video, { kind: "dash", player }));
          after(player, "attachView", (_p, [video]) => isVideo(video) && engines.set(video, { kind: "dash", player }));
        });
        return made;
      },
    });
    // The library is locked against changes, so the page gets a stand-in that
    // differs in this one part.
    return new Proxy(dashjs, { get: (target, name) => (name === "MediaPlayer" ? wrapped : Reflect.get(target, name)) });
  });

  whenSet("shaka", (shaka) => {
    const Original = shaka.Player;
    if (typeof Original !== "function" || !Original.prototype.attach) return null;
    after(Original.prototype, "attach", (player, [video]) => isVideo(video) && engines.set(video, { kind: "shaka", player }));
    shaka.Player = new Proxy(Original, {
      construct(target, args, self) {
        const player = Reflect.construct(target, args, self);
        if (isVideo(args[0])) engines.set(args[0], { kind: "shaka", player });
        return player;
      },
    });
    return shaka;
  });

  const level = (id, width, height, bitrate, text) => ({ id: String(id), width: Number(width) || 0, height: Number(height) || 0, bitrate: Number(bitrate) || 0, text: text ? String(text) : "" });

  // YouTube names its qualities. The heights are the ones it shows itself.
  const YOUTUBE = { highres: 4320, hd2880: 2880, hd2160: 2160, hd1440: 1440, hd1080: 1080, hd720: 720, large: 480, medium: 360, small: 240, tiny: 144 };

  const engineAdapters = {
    hls: (hls) => ({
      levels: () => hls.levels.map((l, i) => level(i, l.width, l.height, l.bitrate, l.height ? "" : l.name)),
      current: () => String(hls.currentLevel),
      auto: () => hls.autoLevelEnabled,
      set: (id) => {
        // nextLevel changes at the next piece without a pause in the picture.
        hls.nextLevel = id === "auto" ? -1 : Number(id);
      },
    }),
    dash: (player) => {
      const five = typeof player.getRepresentationsByType === "function";
      return {
        levels: () =>
          five
            ? player.getRepresentationsByType("video").map((r) => level(r.id, r.width, r.height, (r.bitrateInKbit || r.bandwidth / 1000 || 0) * 1000))
            : player.getBitrateInfoListFor("video").map((r) => level(r.qualityIndex, r.width, r.height, r.bitrate)),
        current: () => String(five ? player.getCurrentRepresentationForType("video")?.id : player.getQualityFor("video")),
        auto: () => player.getSettings().streaming.abr.autoSwitchBitrate.video !== false,
        set: (id) => {
          player.updateSettings({ streaming: { abr: { autoSwitchBitrate: { video: id === "auto" } } } });
          if (id === "auto") return;
          if (five) player.setRepresentationForTypeById("video", id, true);
          else player.setQualityFor("video", Number(id), true);
        },
      };
    },
    shaka: (player) => ({
      levels: () => {
        // One entry per height: the other variants only differ in the sound.
        const active = player.getVariantTracks().find((t) => t.active);
        const seen = new Map();
        for (const t of player.getVariantTracks()) {
          if (active && active.language && t.language !== active.language) continue;
          const old = seen.get(t.height);
          if (!old || t.active || (!old.active && t.bandwidth > old.bandwidth)) seen.set(t.height, t);
        }
        return [...seen.values()].map((t) => level(t.id, t.width, t.height, t.bandwidth));
      },
      current: () => String(player.getVariantTracks().find((t) => t.active)?.id),
      auto: () => player.getConfiguration().abr.enabled,
      set: (id) => {
        player.configure({ abr: { enabled: id === "auto" } });
        if (id === "auto") return;
        const track = player.getVariantTracks().find((t) => String(t.id) === id);
        if (track) player.selectVariantTrack(track, true, 2);
      },
    }),
  };

  function videoJs(video) {
    const box = video.closest(".video-js");
    const player = (box && box.player) || video.player;
    const tech = player && typeof player.tech === "function" && player.tech(true);
    const stream = tech && (tech.vhs || tech.hls);
    if (!stream || typeof stream.representations !== "function") return null;
    const list = () => stream.representations();
    return {
      kind: "videojs",
      levels: () => list().map((r) => level(r.id, r.width, r.height, r.bandwidth)),
      current: () => {
        const media = stream.playlists && stream.playlists.media && stream.playlists.media();
        return media ? String(media.id) : "";
      },
      auto: () => list().every((r) => r.enabled()),
      set: (id) => {
        // The wanted one first: with none switched on for a moment, the player
        // picks one itself and stays with it.
        const wanted = (r) => id === "auto" || String(r.id) === id;
        list().filter(wanted).forEach((r) => r.enabled(true));
        list().filter((r) => !wanted(r)).forEach((r) => r.enabled(false));
        // Otherwise it plays what it has loaded first, up to half a minute.
        const inner = stream.playlistController_;
        if (id !== "auto" && inner && typeof inner.runFastQualitySwitch_ === "function") {
          setTimeout(() => tries(() => String(stream.playlists.media().id) === id && inner.runFastQualitySwitch_()), 300);
        }
      },
    };
  }

  function jwPlayer(video) {
    const box = video.closest(".jwplayer");
    const player = box && typeof globalThis.jwplayer === "function" && globalThis.jwplayer(box.id || box);
    if (!player || typeof player.getQualityLevels !== "function") return null;
    const list = () => player.getQualityLevels() || [];
    const isAuto = (q) => !q.height && !/\d{3,}/.test(q.label || "");
    return {
      kind: "jwplayer",
      levels: () => list().map((q, i) => ({ q, i })).filter(({ q }) => !isAuto(q)).map(({ q, i }) => level(i, q.width, q.height || parseInt(/(\d{3,4})/.exec(q.label)?.[1], 10), q.bitrate, q.label)),
      current: () => String(player.getCurrentQuality()),
      auto: () => isAuto(list()[player.getCurrentQuality()] || {}),
      set: (id) => player.setCurrentQuality(id === "auto" ? Math.max(0, list().findIndex(isAuto)) : Number(id)),
    };
  }

  function youTube(video) {
    const player = video.closest(".html5-video-player");
    if (!player || typeof player.getAvailableQualityLevels !== "function") return null;
    return {
      kind: "youtube",
      levels: () => player.getAvailableQualityLevels().filter((name) => YOUTUBE[name]).map((name) => level(name, 0, YOUTUBE[name], 0)),
      current: () => player.getPlaybackQuality(),
      auto: () => tries(() => player.getPreferredQuality() === "auto", false),
      set: (id) => {
        player.setPlaybackQualityRange(id, id);
        if (typeof player.setPlaybackQuality === "function") player.setPlaybackQuality(id);
      },
    };
  }

  // Vimeo's embedded player only talks in messages, as its official interface
  // does. It answers to the sender, which here is its own window, and would
  // take that answer for the next question, without end. So its answers are
  // caught before it sees them; our questions carry a mark to tell them apart.
  const vimeoSays = { levels: [], now: "auto" };
  const askVimeo = (method, value) => window.postMessage({ method, ...(value === undefined ? {} : { value }), mcl: true }, location.origin);
  if (location.hostname === "player.vimeo.com") {
    window.addEventListener("message", (event) => {
      if (event.source !== window) return;
      const said = typeof event.data === "string" ? tries(() => JSON.parse(event.data), null) : event.data;
      if (!said || said.mcl || !["getQualities", "setQuality"].includes(said.method)) return;
      event.stopImmediatePropagation();
      if (said.method === "getQualities" && Array.isArray(said.value)) {
        vimeoSays.levels = said.value.filter((q) => /^\d/.test(q.id)).map((q) => level(q.id, 0, /^(\d)k/i.test(q.id) ? { 2: 1440, 4: 2160, 8: 4320 }[q.id[0]] : parseInt(q.id, 10), 0));
        vimeoSays.now = String(said.value.find((q) => q.active)?.id || "auto");
      }
    }, true);
    for (const name of ["loadedmetadata", "playing"]) window.addEventListener(name, () => askVimeo("getQualities"), true);
  }
  const vimeo = () => location.hostname === "player.vimeo.com" && vimeoSays.levels.length > 0 && {
    kind: "vimeo",
    levels: () => vimeoSays.levels,
    current: () => vimeoSays.now,
    auto: () => vimeoSays.now === "auto",
    set: (id) => {
      vimeoSays.now = id;
      askVimeo("setQuality", id);
    },
  };

  // Plyr keeps its own list, for HLS as well as for several plain files.
  function plyr(video) {
    const player = video.plyr || video.closest(".plyr")?.plyr;
    const options = player && player.config && player.config.quality && tries(() => player.options.quality, null);
    if (!Array.isArray(options) || options.length < 2) return null;
    // Asked first what is running: with relative addresses Plyr doesn't know it
    // and would load the same file again and again.
    const now = () => Number([...video.querySelectorAll("source")].find((s) => s.src === video.currentSrc)?.getAttribute("size")) || Number(player.quality);
    return {
      kind: "plyr",
      levels: () => options.filter((h) => Number(h) > 0).map((h) => level(h, 0, h, 0)),
      current: () => String(now()),
      auto: () => options.includes(0) && now() === 0,
      set: (id) => {
        const height = id === "auto" ? (options.includes(0) ? 0 : Number(options[0])) : Number(id);
        if (height !== now()) player.quality = height;
      },
    };
  }

  // Several plain files in one <video>: <source src="..." label="720p">.
  function plainSources(video) {
    const list = [...video.querySelectorAll("source[src]")]
      .map((s) => ({ s, height: parseInt(/(\d{3,4})/.exec(s.getAttribute("size") || s.getAttribute("res") || s.getAttribute("label") || s.dataset.quality || s.dataset.res || s.title || "")?.[1], 10) }))
      .filter(({ height }) => height >= 100);
    if (list.length < 2) return null;
    return {
      kind: "sources",
      levels: () => list.map(({ s, height }) => level(s.src, 0, height, 0)),
      current: () => video.currentSrc,
      auto: () => false,
      set: (id) => {
        if (id === "auto" || id === video.currentSrc) return;
        const { currentTime, paused, playbackRate } = video;
        video.src = id;
        video.addEventListener("loadedmetadata", () => {
          video.currentTime = currentTime;
          video.playbackRate = playbackRate;
          if (!paused) tries(() => video.play().catch(() => {}));
        }, { once: true });
      },
    };
  }

  // The last way: the stream's list as it was loaded. It can only be changed
  // for the next loading, so the extension offers to load the page again.
  function streamList() {
    if (!lastLevels.length) return null;
    return {
      kind: "stream",
      levels: () => lastLevels.map((l, i) => level(i, l.width, l.height, l.bitrate)),
      current: () => "",
      auto: () => want === "auto",
      set: () => {},
    };
  }

  function adapter(video) {
    const caught = engines.get(video);
    const ways = [
      () => youTube(video),
      vimeo,
      () => caught && { kind: caught.kind, ...engineAdapters[caught.kind](caught.player) },
      () => jwPlayer(video),
      () => videoJs(video),
      () => isVideo(video) && globalThis.hls && globalThis.hls.media === video && { kind: "hls", ...engineAdapters.hls(globalThis.hls) },
      () => plyr(video),
      () => plainSources(video),
      () => /^blob:/.test(video.currentSrc) && streamList(),
    ];
    for (const way of ways) {
      const found = tries(way, null);
      if (found && tries(() => found.levels().length, 0)) return found;
    }
    return null;
  }

  const questions = {
    want: (_video, { height }) => {
      want = height === "auto" || Number.isInteger(height) ? height : "auto";
      return true;
    },
    levels: (video) => {
      const found = adapter(video);
      if (!found) return null;
      return { kind: found.kind, auto: tries(found.auto, false), current: tries(found.current, ""), levels: found.levels() };
    },
    set: (video, { level: id }) => {
      const found = adapter(video);
      if (!found) return false;
      found.set(id);
      return true;
    },
    // YouTube keeps volume and mute itself and would undo a change made
    // directly on the video with the next one.
    volume: (video, { volume, muted }) => {
      const player = video.closest(".html5-video-player");
      if (!player || typeof player.setVolume !== "function") return false;
      if (typeof volume === "number") player.setVolume(Math.round(volume * 100));
      if (muted === true) player.mute();
      if (muted === false) player.unMute();
      return true;
    },
  };

  function answer(event) {
    const question = tries(() => JSON.parse(event.detail), null);
    if (!question || !Object.hasOwn(questions, question.ask)) return;
    event.stopImmediatePropagation();
    const target = event.composedPath()[0];
    const result = tries(() => questions[question.ask](target, question), null);
    window.dispatchEvent(new CustomEvent("mcl-tell", { detail: JSON.stringify({ id: question.id, result }) }));
  }
  // Again when a page writes itself anew, see content/lasting.js.
  const listen = () => window.addEventListener("mcl-ask", answer, true);
  listen();
  new MutationObserver(listen).observe(document, { childList: true });

  // --- 3. Stream lists ----------------------------------------------------------------

  function look(text) {
    if (!playlist.kindOf(text)) return text;
    lastLevels = playlist.levelsOf(text);
    return playlist.trim(text, (levels) => logic.pickLevel(levels, want));
  }

  for (const name of ["responseText", "response"]) {
    const original = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, name);
    if (!original || !original.get) continue;
    Object.defineProperty(XMLHttpRequest.prototype, name, {
      ...original,
      get: new Proxy(original.get, {
        apply(target, self, args) {
          const value = Reflect.apply(target, self, args);
          // Only finished text that starts like a stream list is looked at.
          if (typeof value !== "string" || (value[0] !== "#" && value[0] !== "<" && value[0] !== "\ufeff") || self.readyState !== 4) return value;
          return tries(() => look(value), value);
        },
      }),
    });
  }

  const STREAM_TYPE = /mpegurl|dash\+xml/i;
  const STREAM_NAME = /\.(m3u8|mpd)(\?|#|$)/i;
  globalThis.fetch = new Proxy(globalThis.fetch, {
    apply(target, self, args) {
      const pending = Reflect.apply(target, self, args);
      return pending.then(async (response) => {
        const isStream = response.ok && response.type !== "opaque" && (STREAM_TYPE.test(response.headers.get("content-type") || "") || STREAM_NAME.test(response.url));
        if (!isStream) return response;
        try {
          const text = await response.clone().text();
          const cut = look(text);
          if (cut === text) return response;
          const headers = new Headers(response.headers);
          headers.delete("content-length");
          headers.delete("content-encoding");
          const changed = new Response(cut, { status: response.status, statusText: response.statusText, headers });
          for (const name of ["url", "redirected", "type"]) Object.defineProperty(changed, name, { value: response[name] });
          return changed;
        } catch {
          return response;
        }
      });
    },
  });
})();
