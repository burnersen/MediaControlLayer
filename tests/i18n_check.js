// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { i18n, settings, logic } = require("./load.js")("shared/settings.js", "shared/logic.js", "shared/i18n.js");
const SRC = path.join(__dirname, "..", "src");
const read = (name) => fs.readFileSync(path.join(SRC, name), "utf8");

test("both languages have the same texts with the same places to fill", () => {
  const { en, de } = i18n.TEXTS;
  assert.deepEqual(Object.keys(de), Object.keys(en));
  for (const key of Object.keys(en)) {
    assert.ok(de[key].trim() && en[key].trim(), key);
    assert.deepEqual([...(de[key].match(/\{\d\}/g) || [])], [...(en[key].match(/\{\d\}/g) || [])], key);
  }
});

test("every text in use exists", () => {
  const used = new Set();
  for (const file of ["content/main.js", "content/ui.js", "options/options.js", "popup/popup.js"]) {
    for (const [, key] of read(file).matchAll(/(?<!i18n\.)\b(?:t|text)\("([a-z_A-Z]+)"/g)) used.add(key);
  }
  for (const file of ["options/options.html", "popup/popup.html"]) for (const [, key] of read(file).matchAll(/data-text="(\w+)"/g)) used.add(key);
  for (const name of Object.keys(settings.TABLE)) used.add(`set_${name}`);
  for (const name of Object.keys(settings.KEYS)) used.add(`key_${name}`);
  for (const name of Object.keys(logic.PICTURE)) used.add(`picture_${name}`);
  for (const name of logic.FITS) used.add(`fit_${name}`);
  assert.deepEqual([...used].filter((key) => !(key in i18n.TEXTS.en)), []);
});

test("every setting and every key has its place on the settings page", () => {
  const page = read("options/options.js");
  for (const name of [...Object.keys(settings.TABLE), ...Object.keys(settings.KEYS)]) assert.ok(page.includes(`"${name}"`), name);
});
