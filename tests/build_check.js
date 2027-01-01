// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { build } = require("../build.js");

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "mcl-build-"));
test.after(() => fs.rmSync(folder, { recursive: true, force: true }));

for (const browser of ["firefox", "chrome"]) {
  test(`${browser}: the manifest names files that exist, each for one world only`, () => {
    build("1.2.3", folder);
    const at = path.join(folder, browser);
    const made = JSON.parse(fs.readFileSync(path.join(at, "manifest.json"), "utf8"));
    assert.equal(made.version, "1.2.3");
    const scripts = made.content_scripts.flatMap((part) => part.js);
    for (const file of [...scripts, ...(made.background.scripts || [made.background.service_worker]), ...Object.values(made.icons), made.options_ui.page, made.action.default_popup]) {
      assert.ok(fs.existsSync(path.join(at, file)), file);
    }
    // Chrome runs a file once per page, whatever world it is listed for.
    assert.equal(new Set(scripts).size, scripts.length);
    assert.deepEqual(made.permissions, ["storage"], "no permission more than needed");
  });
}

test("a version that is none is refused", () => assert.throws(() => build("latest", folder), /not a version/));

test("nothing is loaded from elsewhere and no data goes into the page as HTML", () => {
  const files = fs.readdirSync(path.join(__dirname, "..", "src"), { recursive: true }).filter((f) => /\.(js|html|css)$/.test(f));
  for (const file of files) {
    const text = fs.readFileSync(path.join(__dirname, "..", "src", file), "utf8").replaceAll("https://github.com/burnersen/MediaControlLayer", "").replaceAll("http://www.w3.org/2000/svg", "");
    assert.doesNotMatch(text, /https?:\/\/[a-z]/, file);
    assert.doesNotMatch(text, /innerHTML|insertAdjacentHTML|document\.write|\beval\(/, file);
  }
});
