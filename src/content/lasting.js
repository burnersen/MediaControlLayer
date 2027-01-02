// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// Listeners that stay. A page that writes itself anew after loading
// (document.open) takes every listener off the window and the document, also
// those of extensions, and the keys would be dead until the next loading.
"use strict";

(() => {
  const MCL = (globalThis.MCL = globalThis.MCL || {});
  const list = [];

  function listen(target, type, react, options) {
    list.push([target, type, react, options]);
    target.addEventListener(type, react, options);
  }

  // The same listener twice counts once, so adding all again does no harm.
  // Only the <html> element itself is watched, which changes in this case alone.
  new MutationObserver(() => {
    for (const [target, type, react, options] of list) target.addEventListener(type, react, options);
    for (const call of MCL.onRewritten || []) call();
  }).observe(document, { childList: true });

  MCL.onRewritten = [];
  MCL.listen = listen;
})();
