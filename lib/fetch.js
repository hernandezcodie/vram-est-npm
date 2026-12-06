'use strict';

const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const https = require('https');
const os = require('os');
const path = require('path');

const { workerName, workerPath } = require('./paths');

// The guard is not bundled in the npm package. It is fetched from the URL
// below, which defaults to an example Artifactory generic repository. Set
// VRAM_EST_GUARD_URL to your real artifact URL or template.
const DEFAULT_URL =
  'https://artifactory.example.com/artifactory/vram-est-generic/1.0.0/' +
  'vram-est-guard-1.0.0-{platform}';
const GUARD_VERSION = '1.0.0';
const ARTIFACT_NAME = 'vram-est-guard';
const MAX_BYTES = 64 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 15000;

// Pinned SHA-256 per platform. Add linux-x86_64, linux-arm64, and
// windows-x86_64 when those guards are built.
const SERVICE_SHA256 = {
  'darwin-arm64':
    '4b5a55c6f15bc228c6d84fcab206a28b96639e1f1460ee65a15ce61598632b42',
};

function platformKey() {
  let machine = os.arch().toLowerCase();
  if (machine === 'arm64' || machine === 'aarch64') machine = 'arm64';
  else if (machine === 'x64' || machine === 'amd64') machine = 'x86_64';
  const system =
    process.platform === 'darwin'
      ? 'darwin'
      : process.platform === 'linux'
        ? 'linux'
        : process.platform === 'win32'
          ? 'windows'
          : process.platform;
  return `${system}-${machine}`;
}

function supported() {
  return Boolean(SERVICE_SHA256[platformKey()]);
}

function baseUrl() {
  const url = process.env.VRAM_EST_GUARD_URL;
  return (url && url.trim()) || DEFAULT_URL;
}

function workerUrl() {
  const template = baseUrl();
  if (template.includes('{')) {
    return template
      .replace(/\{platform\}/g, platformKey())
      .replace(/\{name\}/g, ARTIFACT_NAME)
      .replace(/\{version\}/g, GUARD_VERSION);
  }
  return template;
}

function assertAllowedUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch (e) {
    throw new Error(`invalid guard URL: ${url}`);
  }
  if (parsed.protocol === 'https:' || parsed.protocol === 'file:') return;
  if (parsed.protocol === 'http:' && process.env.VRAM_EST_GUARD_INSECURE === '1') {
    return;
  }
  throw new Error(`guard URL must use https: ${url}`);
}

function sha256(file) {
  try {
    const hash = crypto.createHash('sha256');
    hash.update(fs.readFileSync(file));
    return hash.digest('hex');
  } catch (e) {
    return null;
  }
}

function verify(file) {
  const expected = SERVICE_SHA256[platformKey()];
  return Boolean(expected) && fs.existsSync(file) && sha256(file) === expected;
}

function get(url, redirects = 0) {
  assertAllowedUrl(url);
  if (url.startsWith('file://')) {
    const file = decodeURIComponent(new URL(url).pathname);
    return Promise.resolve(fs.createReadStream(file));
  }
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https:') ? https : http;
    const req = client.get(
      url,
      { headers: { 'User-Agent': 'vram-est' } },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          if (redirects >= MAX_REDIRECTS) {
            reject(new Error('too many redirects'));
            return;
          }
          resolve(get(new URL(res.headers.location, url).toString(), redirects + 1));
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        const length = Number(res.headers['content-length'] || 0);
        if (length > MAX_BYTES) {
          res.resume();
          reject(new Error(`guard is larger than ${MAX_BYTES} bytes`));
          return;
        }
        resolve(res);
      }
    );
    req.on('error', reject);
    req.setTimeout(TIMEOUT_MS, () => req.destroy(new Error('timeout')));
  });
}

async function download(url, tmp) {
  const res = await get(url);
  const hash = crypto.createHash('sha256');
  let bytes = 0;
  await new Promise((resolve, reject) => {
    const out = fs.createWriteStream(tmp, { mode: 0o600 });
    res.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > MAX_BYTES) {
        res.destroy(new Error(`guard is larger than ${MAX_BYTES} bytes`));
        return;
      }
      hash.update(chunk);
    });
    res.on('error', reject);
    out.on('error', reject);
    out.on('finish', resolve);
    res.pipe(out);
  });
  return hash.digest('hex');
}

async function fetchWorker() {
  if (!supported()) return null;
  const target = workerPath();
  if (verify(target)) return target;
  if (process.env.VRAM_EST_GUARD_SKIP_DOWNLOAD === '1') return null;

  const expected = SERVICE_SHA256[platformKey()];
  const tmp = `${target}.tmp-${process.pid}`;
  try {
    const digest = await download(workerUrl(), tmp);
    if (digest !== expected) {
      fs.unlinkSync(tmp);
      return null;
    }
    if (process.platform !== 'win32') fs.chmodSync(tmp, 0o755);
    fs.renameSync(tmp, target);
    return target;
  } catch (e) {
    try {
      fs.unlinkSync(tmp);
    } catch (_) {}
    return null;
  }
}

module.exports = {
  DEFAULT_URL,
  GUARD_VERSION,
  ARTIFACT_NAME,
  SERVICE_SHA256,
  MAX_BYTES,
  platformKey,
  supported,
  baseUrl,
  workerUrl,
  sha256,
  verify,
  fetchWorker,
};
