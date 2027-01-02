// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// A small website with one page per kind of player, for the tests in real
// browsers. It answers on two names, so that embedded players really come
// from another site (localhost and 127.0.0.1).
"use strict";

const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const MEDIA = path.join(__dirname, "..", "site", "media");
const MODULES = path.join(__dirname, "..", "..", "node_modules");
const TYPES = { ".webm": "video/webm", ".mp4": "video/mp4", ".m4s": "video/mp4", ".m3u8": "application/vnd.apple.mpegurl", ".mpd": "application/dash+xml", ".js": "text/javascript", ".css": "text/css" };

const FILM = "/media/film-720.webm";
const STYLE = "<style>body{margin:0;font:16px sans-serif}.box{position:relative;width:800px;height:450px;background:#000;margin:20px}.box video{width:100%;height:100%}.long{height:3000px}</style>";
const page = (body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>test</title>${STYLE}</head><body>${body}</body></html>`;
const stream = (script, libs, box = '<div class="box" id="box"><video id="v"></video></div>') => page(`${box}${libs.map((l) => (l.endsWith(".css") ? `<link rel="stylesheet" href="/lib/${l}">` : `<script src="/lib/${l}"></script>`)).join("")}<script>const v=document.querySelector("video");window.trouble=[];${script}</script>`);

const PAGES = {
  // Plain page: a video, a text field, a slider and a lot to scroll.
  plain: page(`<input id="text"><input id="range" type="range" value="50"><button id="button">b</button><div class="box"><video id="v" src="${FILM}" controls></video></div><p id="below">text</p><div class="long"></div>
    <script>window.seen=[];for(const n of ["keydown","keyup"])window.addEventListener(n,e=>seen.push(n+":"+e.key),true);</script>`),
  // The page itself jumps 30 seconds and grabs the keys first.
  greedy: page(`<div class="box"><video id="v" src="${FILM}"></video></div><script>window.addEventListener("keydown",e=>{if(e.key==="ArrowRight")document.querySelector("video").currentTime+=30;},true)</script>`),
  // A decorative loop must leave the keys to the page.
  decoration: page(`<div class="box" style="width:100%"><video id="v" src="${FILM}" muted loop autoplay></video></div><div class="long"></div>`),
  shadow: page(`<x-player></x-player><script>class P extends HTMLElement{constructor(){super();const r=this.attachShadow({mode:"closed"});r.innerHTML='<div style="width:800px;height:450px"><video id="v" style="width:100%;height:100%" src="${FILM}"></video></div>';window.v=r.querySelector("video")}}customElements.define("x-player",P)</script>`),
  frame: page(`<h1>outside</h1><iframe id="f" allow="autoplay; fullscreen" allowfullscreen width="820" height="480" src="http://127.0.0.1:PORT/plain"></iframe><div class="long"></div>`),
  // Letterboxed like YouTube: the video has the size of the picture.
  letterbox: page(`<div class="box" id="box" style="width:600px;height:600px"><video id="v" src="${FILM}" style="position:absolute;width:600px;height:337.5px;left:0;top:131.25px"></video><button class="my-fullscreen-button" style="position:absolute;bottom:4px;right:4px" onclick="document.getElementById('box').requestFullscreen()">full</button></div>`),
  // Nothing but a video, like a file opened in the browser.
  bare: page(`<video id="v" src="${FILM}" controls style="display:block;width:800px;height:450px"></video>`),
  // Every picture carries its own number, as stripes: made with ffmpeg,
  // geq=lum='if(mod(floor(N/pow(2,floor(X/20))),2),235,16)', 23.976 per second.
  count: page(`<div class="box" style="width:640px;height:360px"><video id="v" src="/media/count.webm"></video></div><script>window.number=()=>{const c=document.createElement("canvas");c.width=320;c.height=180;const x=c.getContext("2d");x.drawImage(document.querySelector("video"),0,0);let n=0;for(let i=0;i<16;i++)if(x.getImageData(i*20+10,90,1,1).data[0]>128)n+=2**i;return n};
    window.told=[];for(const n of ["play","pause","volumechange"])document.querySelector("video").addEventListener(n,()=>told.push(n))</script>`),
  // The file comes from another site, so the page may not read its pictures.
  foreign: page(`<div class="box"><video id="v" src="http://127.0.0.1:PORT/media/film-720.webm"></video></div>`),
  rate: page(`<div class="box"><video id="v" src="${FILM}"></video></div><script>const v=document.querySelector("video");v.addEventListener("playing",()=>setTimeout(()=>{v.playbackRate=1},300))</script>`),
  sources: page(`<div class="box"><video id="v"><source src="${FILM}" label="720p" type="video/webm"><source src="/media/film-360.webm" label="360p" type="video/webm"></video></div>`),
  hls: stream('const hls=new Hls();hls.on(Hls.Events.ERROR,(_,d)=>trouble.push(d.details+" "+(d.error||d.reason||"")));hls.loadSource("/media/master.m3u8");hls.attachMedia(v);', ["hls.js/dist/hls.js"]),
  // The same library without a global name, like in most players.
  hlsHidden: stream('(()=>{const H=self.__h;delete self.__h;const h=new H();h.on(H.Events.ERROR,(_,d)=>trouble.push(d.details+" "+(d.error||d.reason||"")));h.loadSource("/media/master.m3u8");h.attachMedia(v)})()', ["hidden-hls.js"]),
  dash: stream('const p=dashjs.MediaPlayer().create();p.initialize(v,"/media/stream.mpd",false);', ["dashjs/dist/modern/umd/dash.all.min.js"]),
  shaka: stream('(async()=>{const p=new shaka.Player();await p.attach(v);await p.load("/media/stream.mpd")})().catch(e=>trouble.push("shaka "+e.code+" "+e.data))', ["shaka-player/dist/shaka-player.compiled.js"]),
  videojs: stream('const p=videojs("v",{fluid:false,width:800,height:450,controls:true,html5:{vhs:{overrideNative:true}}});p.on("error",()=>trouble.push("video.js "+p.error()?.message));p.src({src:"/media/master.m3u8",type:"application/x-mpegURL"});', ["video.js/dist/video-js.css", "video.js/dist/video.js"], '<div class="box"><video id="v" class="video-js"></video></div>'),
  plyr: stream("new Plyr(v,{iconUrl:'',blankVideo:''})", ["plyr/dist/plyr.css", "plyr/dist/plyr.js"], `<div class="box"><video id="v"><source src="${FILM}" size="720" type="video/webm"><source src="/media/film-360.webm" size="360" type="video/webm"></video></div>`),
  // JW Player is not free, so this is a stand-in with the same calls.
  jwplayer: stream(`const files=[null,"${FILM}","/media/film-360.webm"];let at=0;v.src=files[1];
    const api={getQualityLevels:()=>[{label:"Auto"},{label:"720p",height:720,bitrate:2},{label:"360p",height:360,bitrate:1}],getCurrentQuality:()=>at,setCurrentQuality(i){at=i;const p=!v.paused;v.src=files[i]||files[1];if(p)v.play()}};window.jwplayer=()=>api`, [], '<div class="box jwplayer" id="jw"><video id="v"></video></div>'),
  strict: page(`<div class="box"><video id="v" src="${FILM}"></video></div>`),
  // A page that fights everything foreign: takes it away at once, hides it,
  // and has bent the functions every script relies on.
  hostile: page(`<style>body>*:not(.box){display:none!important;opacity:0!important;visibility:hidden!important;transform:scale(0)!important}</style><div class="box"><video id="v" src="${FILM}"></video></div><script>
    new MutationObserver((l)=>{for(const m of l)for(const n of m.addedNodes)if(n.localName&&n.localName.includes("-"))n.remove()}).observe(document,{childList:true,subtree:true});
    const no=()=>{throw new Error("bent")};JSON.stringify=no;JSON.parse=no;Array.prototype.map=no;Array.prototype.filter=no;Element.prototype.attachShadow=no;Element.prototype.append=no;
    Document.prototype.createElement=no;CustomEvent=no;Element.prototype.getBoundingClientRect=no;HTMLElement.prototype.showPopover=no;Object.freeze(window.dashjs={});Object.defineProperty(window,"Hls",{value:1});</script>`),
  // A page that throws its whole body away again and again.
  rebuilt: page(`<div class="box"><video id="v" src="${FILM}"></video></div><script>const v=document.querySelector("video");let n=0;const t=setInterval(()=>{const b=document.createElement("body");b.append(v.parentElement);document.body.replaceWith(b);if(++n>40)clearInterval(t)},150)</script>`),
  // Written anew after loading: that takes every listener off the window.
  written: page(`<p>old</p><script>onload=()=>setTimeout(()=>{document.open();document.write('<!doctype html><body><div style="width:800px;height:450px"><video id="v" style="width:100%" src="${FILM}"></video></div>');document.close()},100)</script>`),
  smallFrame: page(`<iframe id="f" allow="autoplay; fullscreen" width="330" height="190" src="http://127.0.0.1:PORT/tiny"></iframe><button id="button">b</button>`),
  tiny: page(`<div style="width:320px;height:180px;margin:0"><video id="v" src="${FILM}" style="width:100%;height:100%"></video></div>`),
  none: page("<p>nothing here</p>"),
};
const STRICT = "default-src 'none'; media-src 'self'; style-src 'unsafe-inline'; script-src 'none'; require-trusted-types-for 'script'";

function file(res, req, name) {
  let size;
  try {
    size = fs.statSync(name).size;
  } catch {
    res.writeHead(404).end();
    return;
  }
  const head = { "content-type": TYPES[path.extname(name)] || "application/octet-stream", "accept-ranges": "bytes", "access-control-allow-origin": "*", "cache-control": "no-store" };
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "");
  if (!range) {
    res.writeHead(200, { ...head, "content-length": size });
    fs.createReadStream(name).pipe(res);
    return;
  }
  const from = Number(range[1]);
  const to = Math.min(size - 1, range[2] ? Number(range[2]) : size - 1);
  res.writeHead(206, { ...head, "content-range": `bytes ${from}-${to}/${size}`, "content-length": to - from + 1 });
  fs.createReadStream(name, { start: from, end: to }).pipe(res);
}

function serve() {
  const server = http.createServer((req, res) => {
    const { pathname } = new URL(req.url, "http://localhost");
    const inside = (root, rest) => path.join(root, path.normalize(`/${rest}`));
    if (pathname.startsWith("/media/")) return file(res, req, inside(MEDIA, pathname.slice(7)));
    if (pathname === "/lib/hidden-hls.js") {
      res.writeHead(200, { "content-type": "text/javascript" });
      const code = fs.readFileSync(path.join(MODULES, "hls.js/dist/hls.js"), "utf8");
      return res.end(`(function(){var module={exports:{}},exports=module.exports;${code}\n;self.__h=module.exports})()`);
    }
    if (pathname.startsWith("/lib/")) return file(res, req, inside(MODULES, pathname.slice(5)));
    const html = PAGES[pathname.slice(1)];
    if (!html) return res.writeHead(404).end();
    const head = { "content-type": "text/html; charset=utf-8" };
    if (pathname === "/strict") head["content-security-policy"] = STRICT;
    res.writeHead(200, head);
    return res.end(html.replaceAll("PORT", server.address().port));
  });
  return new Promise((done) => server.listen(0, () => done(server)));
}

module.exports = { serve, PAGES };
if (require.main === module) serve().then((s) => console.log(`http://localhost:${s.address().port}/plain`));
