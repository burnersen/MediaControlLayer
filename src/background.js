// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// The post office: passes messages between the frames of a tab and is the
// only one that writes to the storage, so two tabs never undo each other.
// It keeps nothing in memory, because the browser may stop it at any time.
"use strict";

// Chrome starts only this file, Firefox loads the shared ones from the manifest.
if (!globalThis.MCL) importScripts("shared/settings.js", "shared/logic.js");

const api = globalThis.browser ?? globalThis.chrome;
const { settings: rules, logic } = globalThis.MCL;

// A few hundred videos are more than anybody has half watched. The oldest go.
const MOST_POSITIONS = 500;
const MOST_SITES = 1000;

let queue = Promise.resolve();
// One change after the other: reading and writing belong together.
function change(name, edit) {
  const work = async () => {
    const stored = (await api.storage.local.get(name))[name];
    const next = edit(stored && typeof stored === "object" ? stored : {});
    await api.storage.local.set({ [name]: next });
  };
  queue = queue.then(work, work);
  return queue;
}

function shorten(list, most) {
  const entries = Object.entries(list);
  if (entries.length <= most) return list;
  return Object.fromEntries(entries.sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(0, most));
}

const answers = {
  hello: (_message, sender) => ({
    host: logic.siteName(sender.tab?.url || sender.url || ""),
    url: sender.tab?.url || "",
    frameId: sender.frameId ?? 0,
    private: sender.tab?.incognito === true,
  }),

  async pass({ to, message }, sender) {
    if (!sender.tab) return null;
    const parcel = { ...message, from: sender.frameId };
    const options = to === "all" ? undefined : { frameId: to };
    try {
      await api.tabs.sendMessage(sender.tab.id, parcel, options);
    } catch {
      // The frame is gone: tell the others, so they stop sending keys there.
      if (to !== "all") await api.tabs.sendMessage(sender.tab.id, { type: "video", video: null, from: to }).catch(() => {});
    }
    return null;
  },

  position({ key, time }, sender) {
    if (sender.tab?.incognito || typeof key !== "string") return null;
    return change("positions", (list) => {
      if (Number.isFinite(time)) list[key] = { time, at: Date.now() };
      else delete list[key];
      return shorten(list, MOST_POSITIONS);
    });
  },

  async positionOf({ key }) {
    const { positions } = await api.storage.local.get("positions");
    return positions?.[key]?.time ?? null;
  },

  site({ host, part }) {
    if (typeof host !== "string" || !host) return null;
    return change("sites", (list) => {
      const next = { ...list[host], ...part };
      for (const [name, value] of Object.entries(next)) if (value === null) delete next[name];
      const clean = rules.cleanSite(next);
      if (Object.keys(clean).length) list[host] = { ...clean, at: Date.now() };
      else delete list[host];
      return shorten(list, MOST_SITES);
    });
  },

  // For a screenshot of a video the page keeps to itself.
  async visible(_message, sender) {
    if (!sender.tab?.active) return null;
    return api.tabs.captureVisibleTab(sender.tab.windowId, { format: "png" });
  },

  forget: ({ what }) => (["positions", "sites"].includes(what) ? api.storage.local.remove(what) : null),
  settings: ({ value }) => change("settings", () => rules.clean(value)),
};

api.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== api.runtime.id || !Object.hasOwn(answers, message?.type)) return false;
  Promise.resolve()
    .then(() => answers[message.type](message, sender))
    .then((value) => reply(value ?? null), (error) => {
      console.error("MediaControlLayer:", message.type, error);
      reply(null);
    });
  return true;
});
