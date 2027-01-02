// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// Makes the two extensions from src/:
//
//   node build.js [version]     writes dist/firefox and dist/chrome
//
// Firefox and Chrome take the same files, only the manifest differs. The
// version comes from the release (its tag); without one it is 0.0.0, which
// stands for "built by hand".
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const REPO = "https://github.com/burnersen/MediaControlLayer";
const SHARED = ["shared/settings.js", "shared/logic.js"];

function manifest(browser, version) {
  const sites = { matches: ["<all_urls>"], all_frames: true, match_about_blank: true, match_origin_as_fallback: true, run_at: "document_start" };
  const made = {
    manifest_version: 3,
    name: "MediaControlLayer",
    version: version.replace(/-.*$/, ""),
    description: "__MSG_description__",
    default_locale: "en",
    author: "burnersen",
    homepage_url: REPO,
    icons: { 16: "icons/icon-16.png", 32: "icons/icon-32.png", 48: "icons/icon-48.png", 128: "icons/icon-128.png" },
    action: { default_popup: "popup/popup.html", default_title: "MediaControlLayer", default_icon: { 16: "icons/icon-16.png", 32: "icons/icon-32.png" } },
    options_ui: { page: "options/options.html", open_in_tab: true },
    permissions: ["storage"],
    host_permissions: ["<all_urls>"],
    content_scripts: [
      // The page's own world, where the players live. logic.js is a copy with
      // a name of its own: Chrome runs a file only once per page, also when
      // it is listed for both worlds, and the second world then misses it.
      { ...sites, js: ["page/logic.js", "page/playlist.js", "page/bridge.js"], world: "MAIN" },
      { ...sites, js: [...SHARED, "shared/keys.js", "shared/i18n.js", "shared/icons.js", "content/lasting.js", "content/videos.js", "content/player.js", "content/picture.js", "content/parts.js", "content/ui.js", "content/reverse.js", "content/frames.js", "content/screenshot.js", "content/main.js"] },
    ],
  };
  if (browser === "firefox") {
    made.background = { scripts: [...SHARED, "background.js"] };
    made.browser_specific_settings = {
      gecko: {
        id: "mediacontrollayer@burnersen", // never change it: it is how Firefox knows an update
        strict_min_version: "142.0", // data_collection_permissions: 140, on Android 142
        data_collection_permissions: { required: ["none"] },
      },
    };
  } else {
    made.background = { service_worker: "background.js" };
    made.minimum_chrome_version = "119"; // match_origin_as_fallback together with world MAIN
  }
  return made;
}

function build(version = "0.0.0", target = path.join(__dirname, "dist")) {
  if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/.test(version)) throw new Error(`not a version: ${version} (expected 1.2.3)`);
  for (const browser of ["firefox", "chrome"]) {
    const folder = path.join(target, browser);
    fs.rmSync(folder, { recursive: true, force: true });
    fs.cpSync(path.join(__dirname, "src"), folder, { recursive: true });
    fs.copyFileSync(path.join(folder, "shared/logic.js"), path.join(folder, "page/logic.js"));
    fs.copyFileSync(path.join(__dirname, "LICENSE"), path.join(folder, "LICENSE"));
    fs.writeFileSync(path.join(folder, "manifest.json"), `${JSON.stringify(manifest(browser, version), null, 2)}\n`);
  }
  return target;
}

module.exports = { build, manifest };

if (require.main === module) {
  try {
    console.log(`[OK] ${build(process.argv[2])}`);
  } catch (error) {
    console.error(`[ERROR] ${error.message}`);
    process.exit(1);
  }
}
