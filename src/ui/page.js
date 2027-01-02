// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// What the popup and the settings page share: language, look, messages.
"use strict";

globalThis.MCL.page = (() => {
  const MCL = globalThis.MCL;
  const api = globalThis.browser ?? globalThis.chrome;
  let language = "en";

  const t = (key, ...args) => MCL.i18n.text(language, key, ...args);

  function dress(settings) {
    language = MCL.i18n.choose(settings.language, api.i18n.getUILanguage());
    document.documentElement.lang = language;
    if (settings.theme === "auto") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = settings.theme;
    for (const element of document.querySelectorAll("[data-text]")) element.textContent = t(element.dataset.text);
    for (const element of document.querySelectorAll("[data-name]")) {
      element.title = t(element.dataset.name);
      element.setAttribute("aria-label", element.title);
    }
    for (const element of document.querySelectorAll("[data-icon]")) {
      element.prepend(MCL.icons.make(element.dataset.icon));
      delete element.dataset.icon;
    }
  }

  async function load() {
    const stored = await api.storage.local.get(["settings", "sites", "positions"]);
    return {
      settings: MCL.settings.clean(stored.settings),
      // A damaged entry is left out instead of stopping the whole page.
      sites: Object.fromEntries(Object.entries(stored.sites || {}).filter(([, site]) => site && typeof site === "object")),
      positions: Object.keys(stored.positions || {}).length,
    };
  }

  return { api, t, dress, load, send: (message) => api.runtime.sendMessage(message), language: () => language };
})();
