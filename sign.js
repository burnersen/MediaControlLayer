// MediaControlLayer (https://github.com/burnersen/MediaControlLayer)
// Copyright (C) 2027 burnersen
// SPDX-License-Identifier: GPL-3.0-only
//
// Gets the signature of Mozilla that Firefox wants for a lasting installation:
//
//   AMO_JWT_ISSUER=... AMO_JWT_SECRET=... node sign.js 1.2.3
//
// Takes dist/firefox and writes signed/MediaControlLayer-firefox.xpi. Mozilla
// signs every version number only once. So it first asks whether this version
// is there already, and a release that broke off can simply run again.
"use strict";

const { spawnSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const API = "https://addons.mozilla.org/api/v5/addons/addon";
const WAIT = 20 * 60 * 1000; // ms: 4 to 7 minutes are usual, sometimes more
const EVERY = 15 * 1000;

function token(issuer, secret) {
  const now = Math.floor(Date.now() / 1000);
  const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const text = `${part({ alg: "HS256", typ: "JWT" })}.${part({ iss: issuer, jti: crypto.randomUUID(), iat: now, exp: now + 240 })}`;
  return `${text}.${crypto.createHmac("sha256", secret).update(text).digest("base64url")}`;
}

// What is in a folder or an add-on file, without the signature itself.
function contents(folder) {
  const files = fs.readdirSync(folder, { recursive: true }).filter((f) => fs.statSync(path.join(folder, f)).isFile() && !/^META-INF\b/.test(f) && !f.startsWith(".amo-upload-uuid"));
  // Compared as parsed JSON: Mozilla may write the manifest in its own way.
  const read = (f) => (f === "manifest.json" ? JSON.stringify(JSON.parse(fs.readFileSync(path.join(folder, f), "utf8"))) : fs.readFileSync(path.join(folder, f)));
  return new Map(files.sort().map((f) => [f.replaceAll("\\", "/"), crypto.createHash("sha256").update(read(f)).digest("hex")]));
}
function differences(a, b) {
  const [left, right] = [contents(a), contents(b)];
  return [...new Set([...left.keys(), ...right.keys()])].filter((f) => left.get(f) !== right.get(f));
}

async function sign(version) {
  const issuer = process.env.AMO_JWT_ISSUER;
  const secret = process.env.AMO_JWT_SECRET;
  if (!issuer || !secret) throw new Error("AMO_JWT_ISSUER or AMO_JWT_SECRET is missing. Both are secrets of the repository (Settings > Secrets and variables > Actions).");
  const source = path.join(__dirname, "dist", "firefox");
  const manifest = JSON.parse(fs.readFileSync(path.join(source, "manifest.json"), "utf8"));
  if (manifest.version !== version) throw new Error(`dist/firefox is version ${manifest.version}, not ${version}. Run "node build.js ${version}" first.`);

  const ask = (url) => fetch(url, { headers: { authorization: `JWT ${token(issuer, secret)}` } });
  const where = `${API}/${encodeURIComponent(manifest.browser_specific_settings.gecko.id)}/versions/v${version}/`;
  const known = async () => {
    const answer = await ask(where);
    if (answer.status === 404) return null;
    if (answer.status === 401 || answer.status === 403) throw new Error(`Mozilla refuses the keys (${answer.status}). Make new ones on addons.mozilla.org and store them as AMO_JWT_ISSUER and AMO_JWT_SECRET.`);
    if (!answer.ok) throw new Error(`Mozilla answers with ${answer.status}`);
    return (await answer.json()).file;
  };

  const work = fs.mkdtempSync(path.join(os.tmpdir(), "mcl-sign-"));
  try {
    let file = await known();
    if (file) console.log(`[INFO] Mozilla knows version ${version} already (${file.status}).`);
    else {
      // A copy, because web-ext leaves a file of its own in the folder.
      fs.cpSync(source, path.join(work, "source"), { recursive: true });
      const run = spawnSync(path.join(__dirname, "node_modules", ".bin", "web-ext"), ["sign", "--channel", "unlisted", "--source-dir", path.join(work, "source"), "--artifacts-dir", path.join(work, "out"), "--approval-timeout", "0"], {
        stdio: "inherit",
        env: { ...process.env, WEB_EXT_API_KEY: issuer, WEB_EXT_API_SECRET: secret },
      });
      if (run.status !== 0) console.log("[WARN] web-ext ended with an error. Asking Mozilla whether the version arrived anyway.");
    }
    for (const end = Date.now() + WAIT; !file || file.status !== "public"; ) {
      if (Date.now() > end) throw new Error(`no signature after ${WAIT / 60000} minutes. Start the same release again later, it goes on from here.`);
      await new Promise((done) => setTimeout(done, EVERY));
      file = await known().catch((error) => {
        if (/refuses/.test(error.message)) throw error;
        console.log(`[WARN] ${error.message}, trying again.`);
        return null;
      });
      console.log(`[INFO] Waiting for the signature: ${file ? file.status : "not there yet"}`);
    }

    const answer = await ask(file.url);
    if (!answer.ok) throw new Error(`the signed file could not be loaded (${answer.status})`);
    const signed = Buffer.from(await answer.arrayBuffer());
    const sum = `sha256:${crypto.createHash("sha256").update(signed).digest("hex")}`;
    if (sum !== file.hash) throw new Error("the signed file is damaged (checksum differs)");
    const xpi = path.join(work, "signed.xpi");
    fs.writeFileSync(xpi, signed);
    const unpacked = spawnSync("unzip", ["-q", xpi, "-d", path.join(work, "signed")], { stdio: "inherit" });
    if (unpacked.status !== 0) throw new Error("the signed file could not be opened");
    const other = differences(source, path.join(work, "signed"));
    if (other.length) throw new Error(`Mozilla signed something else under this version, these files differ: ${other.join(", ")}. Raise the version.`);
    fs.mkdirSync(path.join(__dirname, "signed"), { recursive: true });
    fs.copyFileSync(xpi, path.join(__dirname, "signed", "MediaControlLayer-firefox.xpi"));
    console.log("[OK] signed/MediaControlLayer-firefox.xpi");
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

module.exports = { token, differences };

if (require.main === module) {
  sign(process.argv[2] || "").catch((error) => {
    console.error(`[ERROR] ${error.message}`);
    process.exit(1);
  });
}
