// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// The picture of the video as a file, as large as the video is running. When
// the page keeps it to itself, the visible part of the tab is taken instead.
"use strict";

(() => {
  const MCL = (globalThis.MCL = globalThis.MCL || {});
  const { logic, videos } = MCL;

  const sheet = (width, height) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas;
  };
  const asFile = (canvas, { jpg, quality }) => new Promise((done, failed) => canvas.toBlob((blob) => (blob ? done(blob) : failed(new Error("no picture"))), jpg ? "image/jpeg" : "image/png", quality));

  async function full(video, kind) {
    const canvas = sheet(video.videoWidth, video.videoHeight);
    canvas.getContext("2d").drawImage(video, 0, 0);
    return { blob: await asFile(canvas, kind), width: canvas.width, height: canvas.height, full: true };
  }

  // capture(): the visible part of the tab as a data address, or null
  async function visible(video, kind, capture) {
    const address = await capture();
    if (!address) return null;
    const image = new Image();
    image.src = address;
    await image.decode();
    const canvas = sheet(image.naturalWidth, image.naturalHeight);
    const pen = canvas.getContext("2d");
    pen.drawImage(image, 0, 0);
    // Only the outermost page knows where it is in the tab.
    if (window === window.top) {
      const scale = image.naturalWidth / innerWidth;
      const { rect } = videos.playerBox(video);
      const left = Math.round(Math.max(0, rect.left) * scale);
      const top = Math.round(Math.max(0, rect.top) * scale);
      const width = Math.round(Math.min(innerWidth, rect.right) * scale) - left;
      const height = Math.round(Math.min(innerHeight, rect.bottom) * scale) - top;
      if (width > 0 && height > 0) {
        canvas.width = width;
        canvas.height = height;
        pen.drawImage(image, -left, -top);
      }
    }
    return { blob: await asFile(canvas, kind), width: canvas.width, height: canvas.height, full: false };
  }

  function save(blob, name) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click(); // never part of the page, so the page does not notice
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }

  // kind: { jpg, quality }, quality from 0 to 1 and only for JPG
  // Returns { width, height, full } or the reason why not: "protected", "none".
  async function take(video, time, kind, capture) {
    if (video.mediaKeys) return "protected"; // the browser would give a black picture
    if (!video.videoWidth || video.readyState < 2) return "none";
    let shot = null;
    try {
      shot = await full(video, kind);
    } catch {
      shot = await visible(video, kind, capture);
    }
    if (!shot) return "none";
    save(shot.blob, logic.pictureName(document.title, time, kind.jpg ? "jpg" : "png"));
    return shot;
  }

  MCL.screenshot = { take };
})();
