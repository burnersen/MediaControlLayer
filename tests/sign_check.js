// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { token, differences } = require("../sign.js");

test("the token for Mozilla is signed and short lived", () => {
  const [head, body, mark] = token("user:1", "s").split(".");
  assert.equal(mark, crypto.createHmac("sha256", "s").update(`${head}.${body}`).digest("base64url"));
  const { iss, iat, exp } = JSON.parse(Buffer.from(body, "base64url"));
  assert.equal(iss, "user:1");
  assert.ok(exp - iat <= 300, "Mozilla allows five minutes at most");
});

test("what Mozilla and web-ext add is no difference, everything else is", () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), "mcl-same-"));
  const put = (name, text) => {
    fs.mkdirSync(path.dirname(path.join(at, name)), { recursive: true });
    fs.writeFileSync(path.join(at, name), text);
  };
  try {
    put("a/manifest.json", '{\n  "version": "1"\n}\n');
    put("a/x.js", "1");
    put("b/manifest.json", '{"version":"1"}');
    put("b/x.js", "1");
    put("b/META-INF/mozilla.rsa", "sign");
    put("a/.amo-upload-uuid", "{}");
    assert.deepEqual(differences(path.join(at, "a"), path.join(at, "b")), []);
    put("b/x.js", "2");
    assert.deepEqual(differences(path.join(at, "a"), path.join(at, "b")), ["x.js"]);
  } finally {
    fs.rmSync(at, { recursive: true, force: true });
  }
});
