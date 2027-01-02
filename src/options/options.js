// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// The settings page. It is drawn from the tables in shared/settings.js, so a
// new setting needs a line there, its texts, and its place in PARTS here.
"use strict";

(() => {
  const { page, keys, logic, icons, settings: rules } = globalThis.MCL;
  const { api, t } = page;
  const content = document.getElementById("content");

  const PARTS = [
    { title: "part_jumps", icon: "forward", names: ["jumpSmall", "jumpMedium", "jumpLarge", "digits"] },
    { title: "part_speed", icon: "speed", names: ["speedStep", "speedStandard", "speedCheck", "speedHold", "rememberSpeed"] },
    { title: "part_quality", icon: "quality", names: ["quality", "rememberPicture"], hint: "quality_hint" },
    { title: "part_shot", icon: "camera", names: ["shotFormat", "shotQuality"] },
    { title: "part_sound", icon: "sound", names: ["volumeStep", "wheel"] },
    { title: "part_behaviour", icon: "settings", names: ["osd", "resume", "resumeMinutes", "pauseOnTab", "pauseOnBlur", "playOnReturn"] },
    { title: "part_look", icon: "language", names: ["language", "theme"] },
  ];
  const UNITS = { jumpSmall: "unit_seconds", jumpMedium: "unit_seconds", jumpLarge: "unit_seconds", resumeMinutes: "unit_minutes" };
  const SIGNS = { volumeStep: "%", speedStep: "×", speedStandard: "×", speedCheck: "×", speedHold: "×" };
  const CHOICES = {
    language: { auto: "like_browser", de: "Deutsch", en: "English" },
    theme: { auto: "like_browser", light: "theme_light", dark: "theme_dark" },
    wheel: { off: "wheel_off", fullscreen: "wheel_fullscreen", always: "wheel_always" },
    quality: { auto: "quality_auto" },
    shotFormat: { png: "shot_png", jpg: "shot_jpg" },
  };

  const SLIDERS = ["shotQuality"];
  const USELESS = { shotQuality: () => settings.shotFormat !== "jpg" };

  let settings = null;
  let sites = {};
  let positions = 0;
  let waiting = null; // the key button that waits for a press

  const make = (tag, cls, text) => {
    const element = document.createElement(tag);
    if (cls) element.className = cls;
    if (text !== undefined) element.textContent = text;
    return element;
  };
  const button = (cls, text, click) => {
    const b = make("button", cls, text);
    b.type = "button";
    b.addEventListener("click", click);
    return b;
  };

  let toastTimer = 0;
  function toast(text, bad) {
    const box = document.getElementById("toast");
    box.textContent = text;
    box.classList.toggle("bad", Boolean(bad));
    box.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (box.hidden = true), bad ? 6000 : 1500);
  }

  async function save() {
    try {
      await page.send({ type: "settings", value: settings });
      toast(t("saved"));
    } catch {
      toast(`${t("not_saved")}\n${t("not_saved_hint")}`, true);
    }
  }

  function field(name) {
    const rule = rules.TABLE[name];
    const line = make("label", "set");
    line.append(make("span", "", t(`set_${name}`)));
    let input;
    if (rule.kind === "flag") {
      input = make("input");
      input.type = "checkbox";
      input.className = "switch";
      input.checked = settings[name];
      input.addEventListener("change", () => {
        settings[name] = input.checked;
        save();
      });
    } else if (rule.kind === "choice") {
      input = make("select");
      for (const value of rule.values) {
        const key = CHOICES[name][value];
        input.append(new Option(key ? t(key) : `${value}p`, value, false, settings[name] === value));
      }
      input.addEventListener("change", async () => {
        settings[name] = rule.values.find((value) => String(value) === input.value);
        await save();
        draw();
      });
    } else if (SLIDERS.includes(name)) {
      input = make("input");
      Object.assign(input, { type: "range", min: rule.min, max: rule.max, step: 1, value: settings[name], disabled: USELESS[name]?.() === true });
      const number = make("output", "", `${input.value} %`);
      input.addEventListener("input", () => (number.textContent = `${input.value} %`));
      input.addEventListener("change", () => {
        settings[name] = Number(input.value);
        save();
      });
      const both = make("span", "with-value");
      both.append(input, number);
      input.id = `set-${name}`;
      line.classList.toggle("useless", input.disabled);
      line.append(both);
      return line;
    } else {
      input = make("input");
      Object.assign(input, { type: "number", min: rule.min, max: rule.max, step: "any", value: settings[name] });
      input.addEventListener("change", () => {
        // Out of range is brought back into it, and the field shows that.
        settings[name] = rules.clean({ ...settings, [name]: input.value })[name];
        input.value = settings[name];
        save();
      });
    }
    input.id = `set-${name}`;
    const unit = UNITS[name] ? t(UNITS[name]) : SIGNS[name];
    if (unit) {
      const both = make("span", "with-unit");
      both.append(input, make("span", "", unit));
      line.append(both);
    } else line.append(input);
    return line;
  }

  const card = (title, icon, ...children) => {
    const box = make("section", "card");
    const head = make("h2", "part");
    const sign = make("span", "sign");
    sign.append(icons.make(icon));
    head.append(sign, t(title));
    box.append(head, ...children);
    return box;
  };

  // --- Keys

  const language = () => page.language();
  function doubles() {
    const count = new Map();
    for (const combo of Object.values(settings.keys)) if (combo) count.set(combo, (count.get(combo) || 0) + 1);
    if (settings.digits) for (const combo of count.keys()) if (/^[0-9]$/.test(combo)) count.set(combo, 2);
    return new Set([...count].filter(([, n]) => n > 1).map(([combo]) => combo));
  }

  function keysCard() {
    const double = doubles();
    const groups = make("div", "groups");
    for (const [title, names] of Object.entries(rules.GROUPS)) {
      const group = make("div");
      group.append(make("h3", "", t(title)));
      for (const name of names) {
        const combo = settings.keys[name];
        const line = make("div", "set");
        const b = button("key", combo ? "" : t("keys_none"), () => listen(b, name));
        if (combo) b.append(...keys.keyParts([combo], language()).map((part) => make(part.key ? "kbd" : "i", "", part.key || part.text)));
        b.id = `key-${name}`;
        b.setAttribute("aria-label", `${t(`key_${name}`)}: ${combo ? keys.label(combo, language()) : b.textContent}`);
        b.classList.toggle("empty", !combo);
        b.classList.toggle("double", double.has(combo));
        line.append(make("span", "", t(`key_${name}`)), b);
        group.append(line);
      }
      groups.append(group);
    }
    const buttons = make("div", "buttons");
    buttons.append(button("ghost", t("keys_reset"), () => {
      settings.keys = { ...rules.KEYS };
      save();
      draw();
    }));
    const box = card("part_keys", "keys", make("p", "hint", t("keys_hint")));
    if (double.size) box.append(make("p", "warn-box", t("keys_double", [...double].map((combo) => keys.label(combo, language())).join(", "))));
    box.append(groups, buttons);
    box.classList.add("all");
    return box;
  }

  function listen(b, name) {
    if (waiting) draw();
    waiting = name;
    const now = document.getElementById(`key-${name}`) || b;
    now.textContent = t("keys_press");
    now.classList.add("waiting");
    now.focus();
  }

  addEventListener("keydown", (e) => {
    if (!waiting) return;
    e.preventDefault();
    e.stopPropagation();
    const combo = keys.fromEvent(e);
    if (!combo) return; // only Shift or Ctrl so far
    const name = waiting;
    if (combo !== "Escape") {
      settings.keys[name] = combo === "Backspace" ? "" : combo;
      save();
    }
    waiting = null;
    draw();
    document.getElementById(`key-${name}`)?.focus();
  }, true);
  // The space bar would click the button again when it comes up.
  addEventListener("keyup", (e) => e.key === " " && e.target.classList?.contains("key") && e.preventDefault(), true);
  addEventListener("pointerdown", (e) => {
    if (!waiting || e.target.id === `key-${waiting}`) return;
    waiting = null;
    draw();
  });

  // --- Remembered

  function remembered(site) {
    const out = [];
    if (site.off) out.push(t("sites_off"));
    if (site.speed) out.push(t("sites_speed", `${logic.formatNumber(site.speed, language(), 2)}×`));
    if (site.quality) out.push(t("sites_quality", site.quality === "auto" ? t("quality_auto") : `${site.quality}p`));
    if (site.picture) out.push(t("sites_picture"));
    if ("pauseOnTab" in site || "pauseOnBlur" in site) out.push(t("sites_pause"));
    return out.join(", ");
  }

  function sitesCard() {
    const box = card("part_sites", "remember");
    const names = Object.keys(sites).sort();
    if (!names.length) box.append(make("p", "muted", t("sites_none")));
    for (const host of names) {
      const line = make("div", "set");
      const what = make("span");
      what.append(make("b", "", host), make("span", "hint", remembered(rules.cleanSite(sites[host]))));
      const all = Object.fromEntries(Object.keys(sites[host]).map((name) => [name, null]));
      line.append(what, button("ghost small", t("sites_forget"), async () => {
        await page.send({ type: "site", host, part: all });
        await reload();
      }));
      box.append(line);
    }
    const line = make("div", "set");
    const forget = button("ghost small", t("positions_forget"), async () => {
      await page.send({ type: "forget", what: "positions" });
      await reload();
    });
    forget.disabled = positions === 0;
    line.append(make("span", "", t("positions", positions)), forget);
    box.append(line);
    return box;
  }

  // --- Page

  function draw() {
    page.dress(settings);
    for (const b of document.querySelectorAll("#lang button")) b.classList.toggle("active", b.dataset.lang === language());
    const parts = make("div", "parts");
    const rest = make("div", "rest");
    parts.append(keysCard(), rest);
    for (const part of PARTS) {
      const box = card(part.title, part.icon, ...part.names.map(field));
      if (part.hint) box.append(make("span", "hint", t(part.hint)));
      rest.append(box);
    }
    rest.append(sitesCard());
    const buttons = make("div", "buttons");
    let sure = false;
    const reset = button("ghost", t("reset_all"), () => {
      if (!sure) {
        sure = true;
        reset.textContent = t("reset_sure");
        return;
      }
      settings = rules.clean(null);
      save();
      draw();
    });
    buttons.append(reset);
    content.replaceChildren(parts, buttons, make("p", "muted tiny", `MediaControlLayer, ${t("version", api.runtime.getManifest().version)}`));
  }

  document.getElementById("lang").addEventListener("click", async (e) => {
    const { lang } = e.target.dataset;
    if (!lang) return;
    settings.language = lang;
    await save();
    draw();
  });

  async function reload() {
    ({ settings, sites, positions } = await page.load());
    draw();
  }
  reload();
})();
