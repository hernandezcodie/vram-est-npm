'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

function guardDir() {
  const override = process.env.VRAM_EST_GUARD_DIR;
  let dir;
  if (override) {
    dir = override;
  } else if (process.platform === 'win32') {
    dir = path.join(
      process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'),
      'vram-est'
    );
  } else {
    dir = path.join(os.homedir(), '.vram-est');
  }
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

function binDir() {
  const dir = path.join(guardDir(), 'bin');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

function workerName() {
  return process.platform === 'win32' ? 'vram-est-guard.exe' : 'vram-est-guard';
}

function workerPath() {
  return path.join(binDir(), workerName());
}

function logPath() {
  return path.join(guardDir(), 'guard.log');
}

function pidPath() {
  return path.join(guardDir(), 'guard.pid');
}

module.exports = {
  guardDir,
  binDir,
  workerName,
  workerPath,
  logPath,
  pidPath,
};
