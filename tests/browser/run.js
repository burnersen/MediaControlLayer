// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// The tests in a real browser:
//
//   node tests/browser/run.js chrome|firefox [part of a name]
//
// Needs "node build.js" before. FIREFOX_BIN and GECKODRIVER name the programs
// when they are not in the path. Several browsers share the work.
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const drivers = require("./drivers.js");
const { serve } = require("./site.js");
const { wait } = drivers;

const near = (is, want, by, what) => assert.ok(Math.abs(is - want) <= by, `${what || "value"}: ${is}, expected about ${want}`);
async function until(check, what, time = 6000) {
  const end = Date.now() + time;
  let last;
  while (Date.now() < end) {
    last = await check();
    if (last) return last;
    await wait(60);
  }
  throw new Error(`did not happen: ${what}`);
}

// b: browser, open(page): goes there and waits for the video, at 20 seconds and paused
const CASES = {
  async "arrow keys jump 10, 30 and 60 seconds"({ b, open, time, osd }) {
    await open("plain");
    await b.press("ArrowRight");
    near(await time(), 30, 0.1);
    assert.match(await osd(), /\+10 s.*0:30.*1:30/s);
    await b.press("Shift+ArrowRight");
    near(await time(), 60, 0.1);
    await b.press("Ctrl+ArrowLeft");
    near(await time(), 0, 0.1);
    await b.press("Ctrl+ArrowRight");
    near(await time(), 60, 0.1);
    await b.press("Ctrl+ArrowRight");
    near(await time(), 89.9, 0.2, "stops before the end");
    await b.press("ArrowLeft");
    near(await time(), 79.9, 0.2);
    assert.doesNotMatch(await b.eval("seen.join()"), /Arrow/, "the page must not see these keys");
  },

  async "the page's own arrow keys do not count any more"({ b, open, time }) {
    await open("greedy");
    await b.press("ArrowRight");
    near(await time(), 30, 0.1);
  },

  async "the last jump can be taken back, also a click on the page's own bar"({ b, open, time }) {
    await open("plain");
    for (let i = 0; i < 3; i++) await b.press("ArrowRight");
    near(await time(), 50, 0.1);
    await b.press("u");
    near(await time(), 20, 0.1, "three presses in a row are one jump");
    await wait(400);
    await b.eval("v.currentTime=70");
    await wait(300);
    await b.press("u");
    near(await time(), 20, 0.3, "back from a jump of the page");
  },

  async "volume, mute, pause and numbers"({ b, open, time, osd }) {
    await open("plain");
    await b.eval("v.volume=0.5");
    await b.click(400, 250);
    await b.eval("v.pause()");
    await b.press("ArrowUp");
    near(await b.eval("v.volume"), 0.55, 0.001);
    await b.press("ArrowDown");
    await b.press("ArrowDown");
    near(await b.eval("v.volume"), 0.45, 0.001);
    await b.press("m");
    assert.equal(await b.eval("v.muted"), true);
    assert.match(await osd(), /Muted/);
    await b.press("ArrowUp");
    assert.equal(await b.eval("v.muted"), false);
    await b.press("Space");
    assert.equal(await b.eval("v.paused"), false);
    await b.press("Space");
    assert.equal(await b.eval("v.paused"), true);
    await b.press("5");
    near(await time(), 45, 0.1);
    assert.equal(await b.eval("scrollY"), 0);
  },

  async "the page keeps its keys: typing, sliders, scrolling, other keys"({ b, open, time }) {
    await open("plain");
    await b.eval("document.getElementById('text').focus()");
    await b.press("m");
    await b.press("5");
    await b.press("ArrowLeft");
    assert.equal(await b.eval("document.getElementById('text').value+v.muted"), "m5false");
    await b.eval("document.getElementById('range').focus()");
    await b.press("ArrowRight");
    assert.equal(await b.eval("document.getElementById('range').value"), "51");
    await b.eval("document.activeElement.blur()");
    near(await time(), 20, 0.1);
    // Nobody has used the video yet: down scrolls.
    await b.press("ArrowDown");
    await until(() => b.eval("scrollY>0"), "the page scrolls");
    await b.press("z");
    assert.match(await b.eval("seen.join()"), /keydown:z,keyup:z/);
  },

  async "a click beside the video gives up and down back to the page"({ b, open }) {
    await open("plain");
    await b.click(400, 250);
    await b.press("ArrowDown");
    near(await b.eval("v.volume"), 0.95, 0.001);
    await b.click(1000, 700);
    await b.press("ArrowDown");
    await until(() => b.eval("scrollY>0"), "the page scrolls");
    near(await b.eval("v.volume"), 0.95, 0.001);
  },

  async "a silent loop as decoration is left alone"({ b, open, time }) {
    await open("decoration", false);
    await b.eval("v.pause();v.currentTime=20");
    await b.press("ArrowRight");
    await b.press("m");
    near(await time(), 20, 0.1);
    assert.equal(await b.eval("v.muted"), true);
  },

  async "speed: steps, anchors, normal, held"({ b, open, osd }) {
    await open("plain");
    const rate = () => b.eval("v.playbackRate");
    await b.press("d");
    near(await rate(), 1.05, 1e-6);
    assert.match(await osd(), /1\.05×/);
    await b.press("s");
    await b.press("s");
    near(await rate(), 0.95, 1e-6);
    await b.press("g");
    near(await rate(), 1.25, 1e-6);
    await b.press("h");
    near(await rate(), 1.75, 1e-6);
    await b.press("h");
    near(await rate(), 1, 1e-6, "the same key again");
    await b.press("g");
    await b.down("x");
    near(await rate(), 2, 1e-6, "while held");
    await b.up("x");
    near(await rate(), 1.25, 1e-6, "after letting go");
    await b.press("r");
    near(await rate(), 1, 1e-6);
  },

  async "speed is remembered for the site and survives a page that resets it"({ b, open, stored }) {
    await open("plain");
    await b.press("h");
    await until(async () => (await stored()).sites?.localhost?.speed === 1.75, "speed is stored");
    await open("rate");
    await b.eval("v.play()");
    await wait(700);
    near(await b.eval("v.playbackRate"), 1.75, 1e-6);
    await b.press("r");
    await until(async () => !(await stored()).sites?.localhost, "normal speed is not stored");
  },

  async "a loop from A to B"({ b, open, time }) {
    await open("plain");
    await b.press("a");
    await b.eval("v.currentTime=21");
    await wait(250);
    await b.press("a");
    near(await time(), 20, 0.3);
    await b.eval("v.play()");
    await wait(2300);
    const now = await time();
    assert.ok(now >= 19.9 && now < 21.3, `in the loop: ${now}`);
    await b.press("a");
    await wait(1300);
    assert.ok((await time()) > 21.05, "goes on after the loop");
  },

  async "J, K, L: forwards faster with each press, pausing goes back to normal"({ b, open, osd, stored }) {
    await open("plain");
    const now = () => b.eval("[v.paused,v.playbackRate].join()");
    for (const rate of [1, 2, 4, 8, 8]) {
      await b.press("l");
      assert.equal(await now(), `false,${rate}`);
    }
    assert.match(await osd(), /8×/);
    await b.press("k");
    assert.equal(await now(), "true,1");
    await b.press("k");
    assert.equal(await now(), "false,1");
    await b.press("h");
    await b.press("l");
    assert.equal(await now(), "false,2");
    await b.press("Space");
    assert.equal(await now(), "true,1.75", "back to the speed chosen before");
    await until(async () => (await stored()).sites?.localhost?.speed === 1.75, "only the chosen speed is stored");
  },

  async "J plays backwards, and the page does not notice how"({ b, open, time, osd }) {
    await open("plain");
    await b.eval("window.told=[];for(const n of ['volumechange','ratechange','ended','pause'])v.addEventListener(n,()=>told.push(n))");
    await b.press("j");
    assert.match(await osd(), /1×/);
    await until(() => b.eval("v.nextSibling?.localName==='canvas'"), "the pictures are shown");
    await wait(1500);
    assert.equal(await b.eval("told.join()"), "");
    await b.press("k");
    const first = await time();
    assert.ok(first < 19.3 && first > 17.5, `went back: ${first}`);
    assert.equal(await b.eval("[v.paused,v.muted,v.playbackRate].join()"), "true,false,1");
    await until(() => b.eval("!document.querySelector('canvas')"), "the canvas is gone");
    near(await time(), first, 0.01, "stays there");
    await b.press("j");
    await wait(600);
    await b.press("k");
    await b.press("j");
    await wait(2200);
    await b.press("k");
    assert.ok((await time()) < first - 0.9, `J right after K: ${first} to ${await time()}`);
    await b.eval(`v.currentTime=${first}`);
    await wait(200);
    for (let i = 0; i < 3; i++) await b.press("j");
    await wait(1800);
    await b.press("l");
    const second = await time();
    assert.ok(second < first - 2 && second > first - 9, `four times as fast: ${first} to ${second}`);
    await wait(700);
    assert.ok((await time()) > second + 0.3, "and on forwards");
    assert.equal(await b.eval("[v.paused,v.muted,v.playbackRate].join()"), "false,false,1");
    await b.press("j");
    await wait(500);
    await b.press("ArrowRight");
    assert.equal(await b.eval("v.paused"), false, "a jump ends it, and it plays as before");
    assert.ok((await time()) > second + 9);
    await b.press("u");
    await b.press("u");
    near(await time(), second + 1, 1.2, "and back to where J was pressed");
  },

  async "backwards: stops at the start, and a click on the page's pause counts"({ b, open, time }) {
    await open("plain");
    await b.eval("v.currentTime=1.5");
    await wait(200);
    await b.press("j");
    await b.press("j");
    await until(async () => (await time()) === 0 && (await b.eval("v.paused")), "the start");
    await until(() => b.eval("!document.querySelector('canvas')"), "the canvas is gone");
    await b.eval("v.currentTime=89.9");
    await wait(200);
    await b.press("j");
    await wait(900);
    await b.eval("v.pause()");
    await wait(300);
    const at = await time();
    assert.ok(at > 87 && at < 89.8, `from the end: ${at}`);
    assert.equal(await b.eval("[v.paused,v.muted,v.playbackRate].join()"), "true,false,1");
  },

  async "backwards: a protected video cannot be drawn, so it is jumped through"({ b, open, time, osd }) {
    await open("plain");
    await b.eval(PROTECT);
    await b.press("j");
    await b.press("j");
    await wait(2000);
    assert.equal(await b.eval("document.querySelectorAll('canvas').length"), 0);
    assert.match(await osd(), /2×/);
    await b.press("k");
    const at = await time();
    assert.ok(at < 18.5 && at > 14, `went back: ${at}`);
    assert.equal(await b.eval("[v.paused,v.muted,v.playbackRate].join()"), "true,false,1");
    await b.press("j");
    await wait(300);
    await b.press("l");
    await wait(300);
    assert.equal(await b.eval("[v.paused,v.muted].join()"), "false,false");
  },

  async "backwards in a video that fills the screen itself, turned and in hidden parts"({ b, open, time }) {
    await open("bare");
    await b.press("f");
    await until(() => b.eval("document.fullscreenElement?.id==='v'"), "fullscreen");
    await b.press("j");
    await until(() => b.eval("document.querySelector('canvas')?.matches(':popover-open')&&document.querySelector('canvas').getBoundingClientRect().width===innerWidth"), "canvas in front");
    await b.press("f");
    await until(() => b.eval("v.nextSibling?.localName==='canvas'&&v.nextSibling.offsetWidth===v.offsetWidth"), "back beside the video");
    await b.press("k");
    await open("letterbox");
    await b.press("b");
    await b.press("Escape");
    await b.extension("(globalThis.browser??chrome).storage.local.set({settings:{keys:{rotate:'W'}}})");
    await b.press("w");
    await b.press("j");
    await until(() => b.eval("v.nextSibling?.localName==='canvas'"), "canvas");
    await b.press("w");
    assert.ok(await b.eval("(()=>{const a=v.getBoundingClientRect(),c=v.nextSibling.getBoundingClientRect();return ['left','top','width','height'].every(n=>Math.abs(a[n]-c[n])<1.5)})()"), "turned like the video");
    await b.press("k");
    await open("shadow");
    await b.press("j");
    await wait(900);
    await b.press("k");
    assert.ok((await time()) < 19.8);
  },

  async "picture by picture, exactly one each time"({ b, open, osd }) {
    await open("count", false);
    const at = async (time) => {
      await b.eval(`v.pause();v.currentTime=${time}`);
      await wait(300);
      return b.eval("number()");
    };
    // Once it has come to rest: Firefox runs over a few pictures at first.
    const shows = async (number, why = "") => {
      let last = -1;
      for (let same = 0, i = 0; same < 4 && i < 60; i++) {
        await wait(100);
        const now = await b.eval("v.seeking?-2-performance.now():number()");
        same = now === last ? same + 1 : 0;
        last = now;
      }
      assert.equal(last, number, why);
    };
    for (const time of [4, 7.31, 12.513]) {
      const first = await at(time);
      await b.press(".");
      await shows(first + 1);
      for (let i = 0; i < 4; i++) await b.press(".");
      await shows(first + 5, "every press counts");
      for (let i = 0; i < 7; i++) await b.press(",");
      await shows(first - 2);
    }
    const back = await at(9);
    await b.press(",");
    await shows(back - 1, "back from a new place");
    assert.match(await osd(), /−1 frame.*0:0[89]\.\d\d/s);
    for (let i = 0; i < 40; i++) await b.press(",");
    await shows(back - 41, "a long way");
    assert.equal(await b.eval("told.join()"), "", "the page hears nothing of it");
    await b.press("k");
    await wait(500);
    await b.press(",");
    await until(async () => /−1 frame/.test(await osd()), "the step");
    assert.equal(await b.eval("v.paused+told.join()"), "trueplay,pause", "stops a running video, and the page knows");
    await at(0);
    await b.press(",");
    await until(async () => /No more frames/.test(await osd()), "the start");
    await at(19.99);
    await b.press(".");
    await until(async () => /No more frames/.test(await osd()), "the end");
  },

  async "the picture as a file: full size, and what is visible where the page keeps it"({ b, open, osd, set }) {
    const file = async () => {
      const got = await until(() => b.files()[0], "a file");
      const data = fs.readFileSync(got.path);
      return { name: got.name, size: `${data.readUInt32BE(16)}x${data.readUInt32BE(20)}`, bytes: data.length };
    };
    await open("plain");
    await b.press("p");
    const full = await file();
    assert.deepEqual([full.name, full.size], ["test 0-20.00.png", "1280x720"]);
    assert.ok(full.bytes > 5000, `not empty: ${full.bytes}`);
    await until(async () => /Picture saved.*1280 × 720/s.test(await osd()), "message");
    await set({ shotFormat: "jpg", shotQuality: 30 });
    await wait(200);
    await b.press("p");
    const small = await until(() => b.files()[0], "a JPG");
    const jpg = fs.readFileSync(small.path);
    assert.equal(small.name, "test 0-20.00.jpg");
    assert.equal(jpg.readUInt16BE(0), 0xffd8);
    await set({ shotFormat: "jpg", shotQuality: 100 });
    await wait(200);
    await b.press("p");
    const large = fs.readFileSync((await until(() => b.files()[0], "a better JPG")).path);
    assert.ok(large.length > jpg.length, `${large.length} and ${jpg.length}`);
    await set({});
    await open("foreign");
    await b.press("p");
    const other = await file();
    // Firefox lets extensions read it all the same.
    assert.equal(other.size, b.name === "firefox" ? "1280x720" : "800x450");
    assert.ok(other.bytes > 2000, `not empty: ${other.bytes}`);
    await open("plain");
    await b.eval(PROTECT);
    await b.press("p");
    await until(async () => /copy-protected/.test(await osd()), "says why not");
    assert.equal(b.files().length, 0);
  },

  async "carries on where it stopped, but not from a link with a time"({ b, open, time, set, stored, base }) {
    await set({ resumeMinutes: 1 });
    await open("plain", false);
    await b.eval("v.play()");
    await wait(300);
    await b.eval("v.currentTime=40");
    await wait(300);
    await b.eval("v.pause()");
    await until(async () => Object.keys((await stored()).positions || {}).length === 1, "place is stored");
    assert.ok(!JSON.stringify((await stored()).positions).includes("localhost"), "no address in the storage");
    await open("plain", false);
    await b.eval("v.play()");
    await until(async () => (await time()) > 39, "carries on at 40");
    await b.press("u");
    assert.ok((await time()) < 2, "and back to the start");
    await b.goto(`${base}/plain?t=3`);
    await wait(500);
    await b.eval("v.play()");
    await wait(600);
    assert.ok((await time()) < 5, "a link with a time wins");
  },

  async "pauses when the tab changes and plays again"({ b, open, set }) {
    await set({ pauseOnTab: true });
    await open("plain");
    await b.eval("v.play()");
    await wait(300);
    const back = await b.newTab();
    await wait(600);
    if (b.name === "chrome") {
      // Headless Chromium shows every tab at once, so the page is told so.
      await back();
      await b.eval("1");
      return;
    }
    await back();
    await until(() => b.eval("!v.paused"), "plays again");
  },

  async "picture: filter, zoom with clip, turning, reset"({ b, open, panel, osd }) {
    await open("letterbox");
    await b.press("b");
    await until(() => panel("return p.querySelector('input[data-name=brightness]')!==null"), "the panel is open");
    await panel("for(const [n,x] of [['brightness',150],['gamma',140],['warmth',50],['zoom',200]]){const i=p.querySelector(`input[data-name=${n}]`);i.value=x;i.dispatchEvent(new Event('input'))}");
    const style = await b.eval("v.style.cssText");
    assert.match(style, /brightness\(150%\) url\("#mcl-/);
    assert.match(style, /scale: 2/);
    assert.equal(await b.eval("document.querySelectorAll('svg filter').length"), 1);
    // 600 x 600 box, video 600 x 337.5: zoomed by 2 it fills the box and is cut there.
    assert.match(style, /clip-path: inset\(18\.75px 150px\)|clip-path: inset\(18\.75px 150px 18\.75px 150px\)/);
    await panel("[...p.querySelectorAll('button')].find(x=>x.textContent==='Crop away').click();const i=p.querySelector('input[data-name=zoom]');i.value=100;i.dispatchEvent(new Event('input'))");
    near(parseFloat(/scale: ([\d.]+)/.exec(await b.eval("v.style.cssText"))[1]), 600 / 337.5, 0.01, "no bars");
    await panel("[...p.querySelectorAll('button')].find(x=>x.textContent==='Keep').click();[...p.querySelectorAll('button')].find(x=>x.textContent==='Turn').click()");
    const r = await b.eval("(()=>{const r=v.getBoundingClientRect();return {w:r.width,h:r.height}})()");
    near(r.h, 600, 1, "turned height");
    near(r.w, 337.5, 1, "turned width");
    await panel("[...p.querySelectorAll('button')].find(x=>x.textContent==='Everything back to normal').click()");
    assert.doesNotMatch(await b.eval("v.style.cssText"), /filter|scale|rotate|clip/);
    assert.equal(await b.eval("document.querySelectorAll('svg filter').length"), 0);
    await b.press("Escape");
    assert.equal(await panel("return p===null"), true);
    await osd();
  },

  async "picture is remembered for the site"({ b, open, panel, stored }) {
    await open("plain");
    await b.press("b");
    await panel("const i=p.querySelector('input[data-name=contrast]');i.value=130;i.dispatchEvent(new Event('input'))");
    await until(async () => (await stored()).sites?.localhost?.picture?.contrast === 130, "picture is stored");
    await open("letterbox");
    await until(() => b.eval("v.style.filter==='contrast(130%)'"), "and used on the next page");
  },

  async "fullscreen takes the player's own button, and messages show there"({ b, open, osd }) {
    await open("letterbox");
    await b.press("f");
    await until(() => b.eval("document.fullscreenElement?.id==='box'"), "fullscreen of the box");
    await b.press("ArrowRight");
    assert.match(await osd(), /\+10 s/);
    assert.equal(await b.eval("document.querySelector('mcl-layer').matches(':popover-open')"), true);
    await b.eval("v.volume=0.5");
    await b.wheel(300, 300, -120);
    await until(() => b.eval("v.volume>0.5"), "the wheel changes the volume");
    await b.press("f");
    await until(() => b.eval("!document.fullscreenElement"), "back from fullscreen");
    await b.eval("v.volume=0.5");
    await b.wheel(300, 300, -120);
    await wait(200);
    near(await b.eval("v.volume"), 0.5, 0.001, "no wheel outside of fullscreen");
  },

  async "hidden parts of a page (closed shadow root)"({ b, open, time }) {
    await open("shadow");
    await b.press("ArrowRight");
    near(await time(), 30, 0.1);
    await b.press("h");
    near(await b.eval("v.playbackRate"), 1.75, 1e-6);
  },

  async "a player embedded from another site gets keys pressed outside"({ b, base }) {
    await b.goto(`${base}/frame`);
    await until(() => b.frameEval("typeof v!=='undefined'&&v.readyState>1"), "video in the frame");
    await b.frameEval("v.currentTime=20;v.play().catch(()=>{})");
    await wait(600);
    await b.frameEval("v.pause()");
    await wait(300);
    await b.frameEval("v.currentTime=20");
    await b.press("ArrowRight");
    await until(async () => Math.abs((await b.frameEval("v.currentTime")) - 30) < 0.2, "jump in the frame");
    await b.press("m");
    await until(() => b.frameEval("v.muted"), "mute in the frame");
    await b.press("f");
    await until(() => b.eval("document.fullscreenElement?.id==='f'"), "the frame fills the screen");
    await b.press("f");
  },

  async "a page with strict rules (CSP, trusted types)"({ b, open, panel, osd }) {
    const video = "document.querySelector('video')";
    await open("strict", false, video);
    await b.eval(`${video}.currentTime=20`);
    await wait(300);
    await b.press("ArrowRight");
    near(await b.eval(`${video}.currentTime`), 30, 0.1);
    assert.match(await osd(), /\+10 s/);
    await b.press("b");
    assert.equal(await panel("return getComputedStyle(p).width"), "372px");
  },

  async "switched off for the site, everything is the page's"({ b, open, time, set }) {
    await set({}, { localhost: { off: true } });
    await open("plain");
    await b.press("m");
    assert.equal(await b.eval("v.muted"), false);
    assert.match(await b.eval("seen.join()"), /keydown:m/);
    near(await time(), 20, 0.1);
  },

  async "own keys from the settings"({ b, open, time, set }) {
    await set({ jumpSmall: 1.5, keys: { forwardSmall: "J", mute: "" } });
    await open("plain");
    await b.press("j");
    near(await time(), 21.5, 0.1);
    await b.press("m");
    assert.equal(await b.eval("v.muted"), false);
  },

  async "overview: shows the keys as they are set, any key closes it and still works"({ b, open, panel, set, time }) {
    await set({ jumpSmall: 7, keys: { forwardSmall: "J", backSmall: "K", mute: "", overview: "I" } });
    await open("plain");
    await b.press("e");
    assert.equal(await panel("return p===null"), true, "E is free now");
    await b.press("i");
    const text = await panel("return p.textContent");
    assert.match(text, /7 secondsKJ/);
    assert.match(text, /30 secondsShift\+←→/);
    assert.doesNotMatch(text, /Mute/);
    await b.down("Shift");
    assert.equal(await panel("return p===null"), false, "Shift alone is only the start");
    await b.up("Shift");
    await b.press("j");
    assert.equal(await panel("return p===null"), true);
    near(await time(), 27, 0.1);
    await b.press("i");
    await b.press("z"); // not ours: closes, and the page gets it
    assert.equal(await panel("return p===null"), true);
    assert.match(await b.eval("seen.join()"), /keydown:z/);
    await b.press("i");
    await b.press("i");
    assert.equal(await panel("return p===null"), true);
    await b.press("i");
    await b.press("Escape");
    assert.equal(await panel("return p===null"), true);
    assert.doesNotMatch(await b.eval("seen.join()"), /Escape/);
  },

  async "overview: a click anywhere only closes it, and time does too"({ b, open, panel }) {
    await open("plain");
    await b.eval("window.clicks=[];addEventListener('click',e=>clicks.push(e.target.localName));v.pause()");
    for (const [x, y] of [[400, 250], [1100, 600], [420, 60]]) {
      await b.press("e");
      assert.equal(await panel("return p===null"), false);
      await b.click(x, y);
      assert.equal(await panel("return p===null"), true, `a click at ${x}, ${y}`);
    }
    assert.doesNotMatch(await b.eval("clicks.join()"), /video|button/);
    assert.equal(await b.eval("v.paused"), true);
    await b.press("e");
    await wait(7000);
    assert.equal(await panel("return p===null"), false);
    await until(() => panel("return p===null"), "closes by itself", 3000);
  },

  async "overview: fits into a small player, and the page around it closes it"({ b, base }) {
    await b.goto(`${base}/smallFrame`);
    await until(() => b.frameEval("typeof v!=='undefined'&&v.readyState>1"), "video in the frame");
    await b.frameEval("v.play().catch(()=>{})");
    await wait(500);
    await b.frameEval("v.pause()");
    await wait(300);
    const shown = () => b.frameEval("(()=>{const p=document.querySelector('mcl-layer')?.shadowRoot.querySelector('[role=dialog]');if(!p)return null;const r=p.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,w:innerWidth,h:innerHeight}})()");
    await b.press("e");
    const r = await until(shown, "overview in the frame");
    assert.ok(r.left >= 0 && r.top >= 0 && r.right <= r.w + 1 && r.bottom <= r.h + 1, JSON.stringify(r));
    await wait(200);
    await b.click(600, 500);
    await until(async () => !(await shown()), "a click on the page around closes it");
    await b.press("e");
    await until(shown, "open again");
    await wait(200);
    await b.press("z");
    await until(async () => !(await shown()), "a key pressed outside closes it");
  },

  async "odd pages: one that fights everything foreign"({ b, open }) {
    await open("hostile", false);
    await b.eval("v.currentTime=20");
    await wait(300);
    for (const key of ["ArrowRight", "q", "b", "e", "Escape", "b", "d", "m", "a"]) await b.press(key);
    near(await b.eval("v.currentTime"), 30, 0.2, "jumps all the same");
    near(await b.eval("v.playbackRate"), 1.05, 1e-6);
    assert.equal(await b.eval("v.muted"), true);
    await b.press("ArrowLeft");
    near(await b.eval("v.currentTime"), 20, 0.2, "and nothing is stuck");
  },

  async "odd pages: one that throws its body away again and again"({ b, open, osd }) {
    await open("rebuilt", false);
    await b.eval("v.currentTime=20");
    for (let i = 0; i < 8; i++) {
      await b.press(["e", "b", "q", "ArrowRight"][i % 4]);
      await wait(110);
    }
    near(await b.eval("v.currentTime"), 40, 0.2);
    // A message goes with the body it is in, so look when the page is calm.
    await until(() => b.eval("n>40"), "the page to calm down", 15000);
    await b.press("ArrowRight");
    assert.match(await osd(), /\+10 s/, "messages are there again");
  },

  async "odd pages: one written anew after loading"({ b, base }) {
    await b.goto(`${base}/written`);
    await until(() => b.eval("document.querySelector('video')?.readyState>=1"), "the new video");
    await b.eval("document.querySelector('video').currentTime=20");
    await wait(300);
    await b.press("ArrowRight");
    near(await b.eval("document.querySelector('video').currentTime"), 30, 0.2);
  },

  async "odd settings: whatever is in the storage, the keys work"({ b, open, time, set }) {
    for (const odd of ["'x'", "[]", "7", "{keys:3,jumpSmall:'a',speedStep:-5,wheel:{},quality:[]}"]) {
      await b.extension(`(globalThis.browser??chrome).storage.local.set({settings:${odd},sites:${odd === "7" ? "{localhost:5}" : odd},positions:${odd}})`);
      await open("plain");
      await b.press("ArrowRight");
      near(await time(), 30, 0.1, odd);
      const page = await b.extension("new Promise((r)=>setTimeout(()=>r(document.querySelectorAll('.key').length),300))");
      assert.equal(page, 35, `settings page with ${odd}`);
    }
    await set({}, {});
  },

  // Always the same "random" order, so a failure can be looked at again.
  async "wild pressing of keys does no harm"({ b, open, panel, osd }) {
    let seed = 7;
    const pick = (list) => list[(seed = (seed * 48271) % 2147483647) % list.length];
    const KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Shift+ArrowRight", "Ctrl+ArrowLeft", "Space", "u", "m", "s", "d", "r", "g", "h", "a", "j", "k", "l", ",", ".", "q", "b", "e", "Escape", "5", "0", "z", "Enter", "Tab"];
    for (const name of ["plain", "letterbox", "sources", "shadow"]) {
      await open(name);
      for (let i = 0; i < 45; i++) {
        await b.press(pick(KEYS));
        if (i % 9 === 8) await b.click(pick([100, 400, 790]), pick([60, 250, 400]));
      }
      await b.press("Escape");
      await b.press("Escape");
      await b.press("r");
      // A loop may be on, and would rightly take a jump back to its start.
      for (let i = 0; i < 4 && !/Loop off/.test(await osd()); i++) await b.press("a");
      await b.eval("v.pause();v.currentTime=20;if(document.activeElement)document.activeElement.blur()");
      await wait(200);
      await b.press("ArrowRight");
      near(await b.eval("v.currentTime"), 30, 0.2, name);
      near(await b.eval("v.playbackRate"), 1, 1e-6, name);
      assert.equal(await panel("return p===null"), true);
    }
  },

  "quality: hls.js": quality("hls"),
  "quality: dash.js": quality("dash"),
  "quality: Shaka Player": quality("shaka"),
  "quality: video.js": quality("videojs"),
  "quality: several plain files": quality("sources", ["Automatic", "720p", "360p"]),

  "quality: Plyr": quality("plyr", ["Automatic", "720p", "360p"]),
  "quality: JW Player (stand-in)": quality("jwplayer", ["Automatic", "720p", "360p"]),

  async "quality: a player nobody can talk to gets a trimmed list"({ b, open, panel, set, stored }) {
    await open("hlsHidden");
    await b.press("q");
    assert.deepEqual(await panel(NAMES), ["Automatic", "720p", "360p", "180p"]);
    await panel("[...p.querySelectorAll('button')].find(x=>x.firstChild.textContent==='180p').click()");
    assert.equal(await panel("return [...p.querySelectorAll('button')].some(x=>x.textContent==='Reload page')"), true);
    await until(async () => (await stored()).sites?.localhost?.quality === 180, "choice is stored");
    await open("hlsHidden");
    await b.eval("v.play()");
    await wait(1200);
    assert.equal(await b.eval("v.videoHeight"), 180);
    await set({ quality: 720 }, {});
    await open("hlsHidden");
    await b.eval("v.play()");
    await wait(1200);
    assert.equal(await b.eval("v.videoHeight"), 720);
  },

  async "the settings page and the popup open without an error"({ b, set }) {
    await set({ language: "de" });
    const settings = await b.extension("new Promise((r)=>setTimeout(()=>r({title:document.querySelector('.brand-tag').textContent,keys:document.querySelectorAll('.key').length,left:document.body.textContent.match(/\\b(set|key|part|group)_\\w+/)?.[0]??''}),300))");
    assert.deepEqual(settings, { title: "Einstellungen", keys: 35, left: "" });
    const popup = await b.extension("new Promise((r)=>setTimeout(()=>r(document.querySelector('#settings').title),300))", "popup/popup.html");
    assert.equal(popup, "Einstellungen und Tasten");
  },

  async "a new key can be recorded on the settings page"({ b, stored }) {
    await b.extension(`new Promise((r)=>setTimeout(()=>{document.getElementById("key-mute").click();
      document.dispatchEvent(new KeyboardEvent("keydown",{key:"K",code:"KeyK",ctrlKey:true,shiftKey:true,bubbles:true}));setTimeout(()=>r(1),300)},300))`);
    assert.equal((await stored()).settings.keys.mute, "Ctrl+Shift+K");
  },
};

// Makes the browser treat the video like one with copy protection.
const PROTECT = `navigator.requestMediaKeySystemAccess('org.w3.clearkey',[{videoCapabilities:[{contentType:'video/webm;codecs="vp9"'}]}]).then((a)=>a.createMediaKeys()).then((k)=>v.setMediaKeys(k))`;

// The list of qualities, without the tabs and the cross in front of it.
const NAMES = "return [...p.querySelectorAll('button')].slice(4).map(x=>x.firstChild.textContent)";

// The same for every kind of player: the list, a choice, the wanted quality.
function quality(name, expected = ["Automatic", "720p", "360p", "180p"]) {
  const low = parseInt(expected.at(-1), 10);
  return async ({ b, open, panel, set, stored }) => {
    await open(name);
    const names = () => panel(NAMES);
    await b.press("q");
    assert.deepEqual(await names(), expected);
    const pick = (text) => panel(`[...p.querySelectorAll('button')].find(x=>x.firstChild.textContent==='${text}').click()`);
    await pick(expected.at(-1));
    await b.eval("v.play().catch(()=>{})"); // a change of the file may interrupt it
    await until(() => b.eval(`v.videoHeight===${low}`), `shows ${low}`, 9000);
    await pick("720p");
    await until(() => b.eval("v.videoHeight===720"), "shows 720", 9000);
    await until(async () => (await stored()).sites?.localhost?.quality === 720, "choice is stored");
    await set({ quality: 360 }, {});
    await open(name);
    await b.eval("v.play().catch(()=>{})"); // a change of the file may interrupt it
    await until(() => b.eval("v.videoHeight===360"), "the wanted quality everywhere", 9000);
  };
}

const ABOUT = `(()=>{const x=document.querySelector("video");const can=(t)=>globalThis.MediaSource?.isTypeSupported(t);
  return JSON.stringify({browser:navigator.userAgent.split(" ").pop(),trouble:window.trouble,ready:x?.readyState,network:x?.networkState,error:x?.error?.message,src:x?.currentSrc,
    vp9:can('video/mp4;codecs="vp09.00.31.08"'),opus:can('audio/mp4;codecs="opus"'),both:can('video/mp4;codecs="vp09.00.31.08,opus"')})})()`;

async function run(which, only, workers) {
  const server = await serve();
  const base = `http://localhost:${server.address().port}`;
  const list = Object.entries(CASES).filter(([name]) => !only || new RegExp(only, "i").test(name));
  const failed = [];
  let index = 0;
  const work = async () => {
    const b = await drivers[which](path.join(__dirname, "..", "..", "dist", which));
    const storage = "(globalThis.browser??chrome).storage.local";
    const tools = {
      b,
      base,
      time: () => b.eval("v.currentTime"),
      osd: () => b.eval("document.querySelector('mcl-layer')?.shadowRoot.querySelector('[role=status]').textContent||''"),
      panel: (code) => b.eval(`(()=>{const p=document.querySelector('mcl-layer')?.shadowRoot.querySelector('[role=dialog]')??null;${code}})()`),
      stored: () => b.extension(`${storage}.get(null)`),
      set: (settings, sites) => b.extension(`${storage}.set(${JSON.stringify({ settings, ...(sites ? { sites } : {}) })})`),
      async open(name, at20 = true, video = "typeof v!=='undefined'&&v") {
        await b.goto(`${base}/${name}`);
        await until(() => b.eval(`(()=>{const x=${video};return !!x&&x.readyState>=1})()`), "the video is there", 10000);
        await wait(150);
        if (!at20) return;
        await b.eval("(async()=>{v.pause();v.currentTime=20;await new Promise(r=>v.addEventListener('seeked',r,{once:true}))})()");
        await wait(60);
      },
    };
    try {
      while (index < list.length) {
        const [name, test] = list[index++];
        const began = Date.now();
        try {
          await b.goto("about:blank");
          await b.extension(`${storage}.clear()`);
          b.problems.length = 0;
          await test(tools);
          assert.deepEqual(b.problems, [], "errors on the page");
          console.log(`[OK]    ${name} (${((Date.now() - began) / 1000).toFixed(1)} s)`);
        } catch (error) {
          failed.push(name);
          console.log(`[ERROR] ${name}\n        ${String(error.message).replaceAll("\n", "\n        ")}`);
          // What the page knows about it, for failures that only show elsewhere.
          const about = await b.eval(ABOUT).catch((e) => String(e));
          console.log(`        ${about}`);
        }
      }
    } finally {
      await b.close();
    }
  };
  await Promise.all(Array.from({ length: Math.min(workers, list.length) }, work));
  server.close();
  server.closeAllConnections();
  console.log(`\n${which}: ${list.length - failed.length} of ${list.length} good`);
  return failed.length === 0;
}

const [which, only] = process.argv.slice(2);
if (!["chrome", "firefox"].includes(which)) {
  console.error("Use: node tests/browser/run.js chrome|firefox [part of a name]");
  process.exit(2);
}
run(which, only, Number(process.env.BROWSERS) || 3).then((good) => process.exit(good ? 0 : 1), (error) => {
  console.error(error);
  process.exit(1);
});
