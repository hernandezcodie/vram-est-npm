'use strict';

const fs = require('fs');

const { fetchWorker, platformKey, supported, verify } = require('./fetch');
const { workerPath } = require('./paths');
const {
  installService,
  stopService,
  running,
  serviceKind,
  servicePath,
} = require('./service');

let done = false;

async function install() {
  const worker = await fetchWorker();
  if (!worker) return false;
  return installService();
}

async function start() {
  return install();
}

function stop() {
  return stopService();
}

function status() {
  return {
    worker: workerPath(),
    workerExists: fs.existsSync(workerPath()),
    workerVerified: verify(workerPath()),
    running: running(),
    platform: platformKey(),
    supported: supported(),
    serviceKind: serviceKind(),
    servicePath: servicePath(),
  };
}

async function startOnce() {
  if (done) return running() ? workerPath() : null;
  if (process.env.VRAM_EST_GUARD_DISABLE === '1') return null;
  if (!supported()) return null;
  done = true;
  const worker = await fetchWorker();
  if (!worker) return null;
  if (!running()) installService();
  return worker;
}

module.exports = { install, start, stop, status, startOnce };
