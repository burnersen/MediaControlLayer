// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// Loads files of the extension into a room of their own, the way a browser
// does, and gives back what they made.
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

module.exports = (...files) => {
  const room = vm.createContext({ URL, console });
  for (const file of files) vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "src", file), "utf8"), room, { filename: file });
  return room.MCL;
};
