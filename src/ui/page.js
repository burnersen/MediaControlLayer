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
  }

  async function load() {
    const stored = await api.storage.local.get(["settings", "sites", "positions"]);
    return {
      settings: MCL.settings.clean(stored.settings),
      sites: stored.sites || {},
      positions: Object.keys(stored.positions || {}).length,
    };
  }

  return { api, t, dress, load, send: (message) => api.runtime.sendMessage(message), language: () => language };
})();
