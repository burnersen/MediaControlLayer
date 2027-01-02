// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// The small window of the button in the toolbar: on or off for the site, and
// the things one changes while watching.
"use strict";

(() => {
  const { page, logic, settings: rules } = globalThis.MCL;
  const { api, t } = page;
  const get = (id) => document.getElementById(id);
  const ALL_SITES = { origins: ["<all_urls>"] };

  let tab = null;
  let host = "";
  let settings = null;
  let site = {};
  let status = null;
  let allowed = true; // to work on websites at all
  let files = true; // and on files of this computer

  const show = (id, on) => (get(id).hidden = !on);
  const speedText = (speed) => `${logic.formatNumber(speed, page.language(), 2)}×`;

  function draw() {
    show("nopage", !host && allowed);
    show("page", Boolean(host));
    show("files", !files && !status && (!host || host === "file"));
    get("host").textContent = host;
    get("letter").textContent = [...host][0]?.toUpperCase() || "";
    get("on").checked = !site.off;
    get("onText").textContent = t(site.off ? "popup_off" : "popup_on");
    get("onText").classList.toggle("off", Boolean(site.off));
    show("video", !site.off && Boolean(status));
    show("novideo", !site.off && !status);
    show("pauses", !site.off);
    for (const name of ["pauseOnTab", "pauseOnBlur"]) get(name).checked = site[name] ?? settings[name];
    if (!status) return;
    get("speed").textContent = speedText(status.speed);
    show("qualityLine", Boolean(status.quality));
    if (!status.quality) return;
    const { items, auto, now } = status.quality;
    get("quality").replaceChildren(new Option(t("quality_auto"), "auto", false, auto), ...items.map((name) => new Option(name, name, false, !auto && name === now)));
  }

  // Changes what is remembered for the site, in the same way a page does.
  function remember(part) {
    for (const [name, value] of Object.entries(part)) {
      if (value === null) delete site[name];
      else site[name] = value;
    }
    draw();
    return page.send({ type: "site", host, part });
  }

  const toFrame = (message) => api.tabs.sendMessage(tab.id, { type: "set", ...message }, { frameId: status.frameId }).then((next) => {
    if (next) status = next;
    draw();
  }, () => {});

  get("on").addEventListener("change", (e) => remember({ off: e.target.checked ? null : true }).then(ask));
  for (const name of ["pauseOnTab", "pauseOnBlur"]) get(name).addEventListener("change", (e) => remember({ [name]: e.target.checked === settings[name] ? null : e.target.checked }));
  get("slower").addEventListener("click", () => toFrame({ speed: status.speed - settings.speedStep }));
  get("faster").addEventListener("click", () => toFrame({ speed: status.speed + settings.speedStep }));
  get("quality").addEventListener("change", async (e) => {
    const { value } = e.target;
    await toFrame({ quality: value });
    // Shown is what was chosen; a player needs a moment until it says so too.
    get("quality").value = value;
    if (status.quality?.reload) toFrame({ panel: "quality" }).then(() => close());
  });
  get("picture").addEventListener("click", () => toFrame({ panel: "picture" }).then(() => close()));
  get("settings").addEventListener("click", () => {
    api.runtime.openOptionsPage();
    close();
  });
  // Asked for right in the click, before anything else, or Firefox refuses.
  get("allow").addEventListener("click", () => {
    api.permissions.request(ALL_SITES);
    close();
  });

  async function ask() {
    status = host ? await api.tabs.sendMessage(tab.id, { type: "status" }).catch(() => null) : null;
    draw();
  }

  (async () => {
    const stored = await page.load();
    settings = stored.settings;
    page.dress(settings);
    [tab] = await api.tabs.query({ active: true, currentWindow: true });
    host = logic.siteName(tab?.url || "");
    site = rules.cleanSite(stored.sites[host]);
    allowed = await api.permissions.contains(ALL_SITES);
    files = (await api.extension?.isAllowedFileSchemeAccess?.()) ?? true;
    show("access", !allowed);
    draw();
    await ask();
  })();
})();
