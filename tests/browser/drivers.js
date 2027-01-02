// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// The same few commands for two browsers, so every test runs in both:
// Chromium through Playwright, Firefox through geckodriver (Playwright cannot
// load an extension into Firefox).
"use strict";

const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const temporary = (name) => fs.mkdtempSync(path.join(os.tmpdir(), `mcl-${name}-`));

async function chrome(folder, { scale = 1, width = 1280, height = 900 } = {}) {
  const { chromium } = require("playwright");
  const profile = temporary("chrome");
  const context = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    headless: true,
    viewport: { width, height },
    deviceScaleFactor: scale,
    args: [`--disable-extensions-except=${folder}`, `--load-extension=${folder}`, "--autoplay-policy=no-user-gesture-required", "--mute-audio", "--lang=en-US"],
  });
  const worker = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker"));
  const base = worker.url().replace(/background\.js$/, "");
  let page = context.pages()[0];
  const problems = [];
  const files = [];
  const listen = (p) => {
    p.on("download", async (d) => files.push({ name: d.suggestedFilename(), path: await d.path() }));
    p.on("pageerror", (e) => problems.push(String(e)));
    // What the extension caught itself is a mistake too, only without harm.
    p.on("console", (m) => m.text().startsWith("MediaControlLayer:") && problems.push(m.text()));
  };
  listen(page);
  return {
    name: "chrome",
    base,
    problems,
    files: () => files.splice(0),
    goto: (url) => page.goto(url, { waitUntil: "load" }),
    eval: (code) => page.evaluate(code),
    press: async (combo) => page.keyboard.press(combo.replace("Ctrl", "Control")),
    down: (key) => page.keyboard.down(key),
    up: (key) => page.keyboard.up(key),
    click: (x, y) => page.mouse.click(x, y),
    wheel: async (x, y, dy) => {
      await page.mouse.move(x, y);
      await page.mouse.wheel(0, dy);
    },
    shot: async (file) => file && page.screenshot({ path: file }),
    frameEval: (code) => page.frames()[1].evaluate(code),
    // Runs code in one of the extension's own pages, kept in a tab beside.
    extension: async (code, file = "options/options.html") => {
      const tab = await context.newPage();
      listen(tab);
      try {
        await tab.goto(base + file);
        return await tab.evaluate(code);
      } finally {
        await tab.close();
        await page.bringToFront();
      }
    },
    newTab: async () => {
      const old = page;
      const tab = await context.newPage();
      return async () => {
        await tab.close();
        page = old;
        await page.bringToFront();
      };
    },
    context,
    page: () => page,
    close: async () => {
      await context.close();
      fs.rmSync(profile, { recursive: true, force: true });
    },
  };
}

const ELEMENT = "element-6066-11e4-a52e-4f735466cecf";
const KEY_CODES = { ArrowLeft: "\ue012", ArrowUp: "\ue013", ArrowRight: "\ue014", ArrowDown: "\ue015", Shift: "\ue008", Ctrl: "\ue009", Alt: "\ue00a", Escape: "\ue00c", Space: " ", Tab: "\ue004", Enter: "\ue007" };

async function firefox(folder, { width = 1280, height = 900 } = {}) {
  const port = 4500 + Math.floor(Math.random() * 400);
  const bin = process.env.FIREFOX_BIN;
  const downloads = temporary("downloads");
  const driver = spawn(process.env.GECKODRIVER || "geckodriver", ["--port", String(port), "--allow-system-access"], { stdio: "ignore", env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: "1" } });
  const call = async (method, where, body) => {
    const answer = await fetch(`http://127.0.0.1:${port}${where}`, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    const { value } = await answer.json();
    if (!answer.ok) throw new Error(`${where}: ${value.error}: ${value.message}`);
    return value;
  };
  for (let i = 0; ; i++) {
    try {
      await call("GET", "/status");
      break;
    } catch (error) {
      if (i > 50) throw error;
      await wait(100);
    }
  }
  const { sessionId } = await call("POST", "/session", {
    capabilities: {
      alwaysMatch: {
        "moz:firefoxOptions": {
          ...(bin ? { binary: bin } : {}),
          args: ["-headless", `-width=${width}`, `-height=${height + 86}`],
          prefs: { "media.autoplay.default": 0, "media.volume_scale": "0.0", "intl.locale.requested": "en-US", "browser.download.folderList": 2, "browser.download.dir": downloads, "browser.download.useDownloadDir": true, "browser.download.alwaysOpenPanel": false, "full-screen-api.warning.timeout": 0, "media.autoplay.blocking_policy": 0 },
        },
      },
    },
  });
  const s = `/session/${sessionId}`;
  await call("POST", `${s}/window/rect`, { width, height: height + 86 });
  const id = await call("POST", `${s}/moz/addon/install`, { path: folder, temporary: true });
  const system = async (script, args = []) => {
    await call("POST", `${s}/moz/context`, { context: "chrome" });
    try {
      return await call("POST", `${s}/execute/sync`, { script, args });
    } finally {
      await call("POST", `${s}/moz/context`, { context: "content" });
    }
  };
  const base = await system("return WebExtensionPolicy.getByID(arguments[0]).getURL('')", [id]);
  // Code may be a promise, as with Playwright.
  const run = async (code) => {
    const text = typeof code === "function" ? `(${code})()` : code;
    const answer = await call("POST", `${s}/execute/async`, { script: `const done=arguments[0];Promise.resolve().then(()=>window.eval(${JSON.stringify(text)})).then((v)=>done({v}),(e)=>done({e:String(e)}))`, args: [] });
    if (answer.e && /^EvalError/.test(answer.e)) {
      // A page with strict rules: run it beside the page instead of in it.
      return call("POST", `${s}/execute/sync`, { script: `return (${text})`, args: [] });
    }
    if (answer.e) throw new Error(answer.e);
    return answer.v;
  };
  const act = (actions) => call("POST", `${s}/actions`, { actions });
  const keys = (list) => act([{ type: "key", id: "k", actions: list.map(([type, key]) => ({ type, value: KEY_CODES[key] || key })) }]);
  const main = await call("GET", `${s}/window`);
  return {
    name: "firefox",
    base,
    problems: [],
    // Firefox writes into a ".part" first and leaves an empty file beside it.
    files: () => {
      const names = fs.readdirSync(downloads);
      if (names.some((name) => name.endsWith(".part") || !fs.statSync(path.join(downloads, name)).size)) return [];
      return names.map((name) => {
        const to = path.join(temporary("taken"), name);
        fs.renameSync(path.join(downloads, name), to);
        return { name, path: to };
      });
    },
    goto: (url) => call("POST", `${s}/url`, { url }),
    eval: run,
    press: (combo) => {
      const parts = combo.split("+");
      return keys([...parts.map((p) => ["keyDown", p]), ...parts.reverse().map((p) => ["keyUp", p])]);
    },
    down: (key) => keys([["keyDown", key]]),
    up: (key) => keys([["keyUp", key]]),
    click: (x, y) => act([{ type: "pointer", id: "m", actions: [{ type: "pointerMove", x, y, duration: 0 }, { type: "pointerDown", button: 0 }, { type: "pointerUp", button: 0 }] }]),
    wheel: (x, y, dy) => act([{ type: "wheel", id: "w", actions: [{ type: "scroll", x, y, deltaX: 0, deltaY: dy }] }]),
    shot: async (file) => file && fs.writeFileSync(file, Buffer.from(await call("GET", `${s}/screenshot`), "base64")),
    frameEval: async (code) => {
      const frame = await call("POST", `${s}/element`, { using: "css selector", value: "iframe" });
      await call("POST", `${s}/frame`, { id: { [ELEMENT]: frame[ELEMENT] } });
      try {
        return await run(code);
      } finally {
        await call("POST", `${s}/frame`, { id: null });
      }
    },
    extension: async (code, file = "options/options.html") => {
      const before = await call("GET", `${s}/window/handles`);
      await system(
        "const p=WebExtensionPolicy.getByID(arguments[0]);gBrowser.selectedTab=gBrowser.addTab(p.getURL(arguments[1]),{triggeringPrincipal:p.extension.principal})",
        [id, file],
      );
      let tab;
      for (let i = 0; i < 50 && !tab; i++) {
        tab = (await call("GET", `${s}/window/handles`)).find((h) => !before.includes(h));
        if (!tab) await wait(50);
      }
      await call("POST", `${s}/window`, { handle: tab });
      try {
        await wait(400);
        const text = typeof code === "function" ? `(${code})()` : code;
        // No eval in an extension page, its own rules forbid that.
        const answer = await call("POST", `${s}/execute/async`, { script: `const done=arguments[0];const window_=window;(async()=>(${text}))().then((v)=>done({v}),(e)=>done({e:String(e)}))`, args: [] });
        if (answer.e) throw new Error(answer.e);
        return answer.v;
      } finally {
        await call("DELETE", `${s}/window`);
        await call("POST", `${s}/window`, { handle: main });
      }
    },
    newTab: async () => {
      const { handle } = await call("POST", `${s}/window/new`, { type: "tab" });
      await call("POST", `${s}/window`, { handle });
      return async () => {
        await call("DELETE", `${s}/window`);
        await call("POST", `${s}/window`, { handle: main });
      };
    },
    close: async () => {
      await call("DELETE", s).catch(() => {});
      driver.kill();
      fs.rmSync(downloads, { recursive: true, force: true });
    },
  };
}

module.exports = { chrome, firefox, wait };
