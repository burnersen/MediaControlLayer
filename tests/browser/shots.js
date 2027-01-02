// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// Makes the pictures for README, manual and website:
//
//   node build.js && node tests/browser/shots.js
//
// The film on them is drawn here (needs ffmpeg), so no foreign picture is used.
"use strict";

const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { chrome, wait } = require("./drivers.js");

const ROOT = path.join(__dirname, "..", "..");
const OUT = path.join(ROOT, "screenshots");
const SCENE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720"><defs>
<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22336b"/><stop offset=".45" stop-color="#b5577a"/><stop offset=".72" stop-color="#f3a25c"/><stop offset="1" stop-color="#ffdf9a"/></linearGradient>
<linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e79a68"/><stop offset="1" stop-color="#2b3a66"/></linearGradient></defs>
<rect width="1280" height="720" fill="url(#s)"/><circle cx="820" cy="385" r="58" fill="#fff1c4"/><circle cx="820" cy="385" r="120" fill="#fff1c4" opacity=".18"/>
<path d="M0 430 L150 300 L260 385 L420 230 L560 400 L700 320 L860 440 L1010 290 L1150 400 L1280 330 V540 H0Z" fill="#6b4a78"/>
<path d="M0 480 L210 390 L380 470 L560 400 L760 490 L980 410 L1280 480 V560 H0Z" fill="#43386b"/>
<rect y="520" width="1280" height="200" fill="url(#w)"/><path d="M760 525 h120 l60 195 h-240z" fill="#ffe2a6" opacity=".35"/>
<path d="M0 560 Q200 530 360 575 T700 640 T1280 600 V720 H0Z" fill="#1b2447"/>
${[60, 130, 190, 1080, 1150, 1225].map((x, i) => `<path d="M${x} ${600 - (i % 3) * 14} l-34 78 h20 l-26 52 h80 l-26 -52 h20z" fill="#111935"/>`).join("")}</svg>`;

const SITE = (name) => `<!doctype html><meta charset="utf-8"><title>${name}</title><style>
body{margin:0;font:15px/1.5 "Segoe UI",system-ui,sans-serif;background:#f6f7f9;color:#222}header{height:52px;background:#fff;border-bottom:1px solid #e3e6ea;display:flex;align-items:center;padding:0 24px;font-weight:700}
main{padding:24px;display:grid;grid-template-columns:960px 1fr;gap:24px}.p{position:relative;width:960px;height:540px;background:#000;border-radius:10px;overflow:hidden}video{width:100%;height:100%;display:block}
.b{height:14px;border-radius:7px;background:#dfe3e8;margin:10px 0}.t{height:92px;border-radius:8px;background:#dfe3e8;margin-bottom:12px}</style>
<header>example.org</header><main><div><div class="p"><video id="v"><source src="/film.webm?1080" label="1080p"><source src="/film.webm?720" label="720p"><source src="/film.webm?480" label="480p"></video></div><h2 style="margin:14px 0 4px">${name}</h2><div class="b" style="width:60%"></div><div class="b" style="width:40%"></div></div><div>${'<div class="t"></div>'.repeat(6)}</div></main>`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "mcl-shots-"));
  const b = await chrome(path.join(ROOT, "dist", "chrome"), { scale: 2, width: 1280, height: 760 });
  const page = b.page();
  const storage = "chrome.storage.local";
  try {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.setContent(`<body style="margin:0">${SCENE}</body>`);
    await page.screenshot({ path: path.join(work, "scene.png") });
    execFileSync("ffmpeg", ["-v", "error", "-y", "-loop", "1", "-r", "4", "-i", path.join(work, "scene.png"), "-f", "lavfi", "-i", "sine=f=220", "-t", "700", "-vf", "scale=1280:720", "-c:v", "libvpx-vp9", "-b:v", "300k", "-deadline", "realtime", "-cpu-used", "8", "-g", "400", "-c:a", "libopus", "-b:a", "16k", path.join(work, "film.webm")]);
    await page.setViewportSize({ width: 1280, height: 760 });
    const film = fs.readFileSync(path.join(work, "film.webm"));
    await page.route("https://example.org/**", (route) => {
      if (!route.request().url().includes("film.webm")) return route.fulfill({ contentType: "text/html", body: SITE(route.request().url().endsWith("de") ? "Abend am See" : "Evening at the lake") });
      const from = Number(/bytes=(\d+)/.exec(route.request().headers().range || "")?.[1] || 0);
      return route.fulfill({ status: 206, contentType: "video/webm", headers: { "accept-ranges": "bytes", "content-range": `bytes ${from}-${film.length - 1}/${film.length}` }, body: film.subarray(from) });
    });

    for (const language of ["en", "de"]) {
      const shot = (name, target = page, options = {}) => target.screenshot({ path: path.join(OUT, `${name}-${language}.png`), ...options });
      await b.extension(`${storage}.clear().then(()=>${storage}.set({settings:{language:"${language}",quality:1080}}))`);
      await page.goto(`https://example.org/${language}`);
      await wait(600);
      await page.evaluate("v.currentTime=303");
      await wait(300);
      await page.keyboard.press("Shift+ArrowRight");
      await wait(350);
      await shot("01-jump");
      await page.keyboard.press("b");
      await page.evaluate(() => {
        const panel = document.querySelector("mcl-layer").shadowRoot.querySelector("[role=dialog]");
        for (const [name, value] of Object.entries({ brightness: 118, contrast: 112, saturation: 135, warmth: 20 })) {
          const input = panel.querySelector(`[data-name=${name}]`);
          input.value = value;
          input.dispatchEvent(new Event("input"));
        }
      });
      await wait(600);
      await shot("02-picture");
      await page.evaluate(() => document.querySelector("mcl-layer").shadowRoot.querySelector("[role=dialog] button").click());
      await wait(200);
      await shot("03-quality");
      await page.keyboard.press("Escape");
      await page.keyboard.press("e");
      await wait(300);
      await shot("06-keys");
      await page.keyboard.press("Escape");
      await wait(600);

      const tab = await b.context.newPage();
      await tab.setViewportSize({ width: 1180, height: 900 });
      await tab.goto(`${b.base}options/options.html`);
      await wait(400);
      await shot("04-settings", tab, { fullPage: true });
      // The popup asks for the tab in front, so it is told which one is meant.
      await tab.setViewportSize({ width: 340, height: 420 });
      await tab.addInitScript(() => {
        const query = chrome.tabs.query.bind(chrome.tabs);
        chrome.tabs.query = async () => (await query({})).filter((t) => t.url.startsWith("https://example.org"));
      });
      await tab.goto(`${b.base}popup/popup.html`);
      await wait(500);
      await shot("05-popup", tab, { fullPage: true });
      await tab.close();
    }
  } finally {
    await b.close();
    fs.rmSync(work, { recursive: true, force: true });
  }
})();
