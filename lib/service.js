'use strict';

const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { guardDir, logPath, pidPath, workerPath } = require('./paths');

const LABEL = 'com.vram-est.guard';
const SYSTEMD_UNIT = 'vram-est-guard.service';
const WINDOWS_TASK = 'VRAM Est Guard';

function run(cmd, args) {
  try {
    return spawnSync(cmd, args, { encoding: 'utf8', timeout: 10000 });
  } catch (e) {
    return { status: 1 };
  }
}

function xml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// ---- macOS launchd -------------------------------------------------------

function launchdPath() {
  return path.join(os.homedir(), 'Library', 'LaunchAgents', `${LABEL}.plist`);
}

function launchdWrite() {
  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
  <key>Label</key><string>${xml(LABEL)}</string>
  <key>ProgramArguments</key><array><string>${xml(workerPath())}</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ProcessType</key><string>Background</string>
  <key>WorkingDirectory</key><string>${xml(guardDir())}</string>
  <key>StandardOutPath</key><string>${xml(logPath())}</string>
  <key>StandardErrorPath</key><string>${xml(logPath())}</string>
</dict>
</plist>
`;
  const file = launchdPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, plist);
  return file;
}

function launchdInstall() {
  const domain = `gui/${process.getuid()}`;
  const plist = launchdWrite();
  run('/bin/launchctl', ['bootout', `${domain}/${LABEL}`]);
  return run('/bin/launchctl', ['bootstrap', domain, plist]).status === 0;
}

function launchdStop() {
  const domain = `gui/${process.getuid()}`;
  return run('/bin/launchctl', ['bootout', `${domain}/${LABEL}`]).status === 0;
}

function launchdRunning() {
  const domain = `gui/${process.getuid()}`;
  return run('/bin/launchctl', ['print', `${domain}/${LABEL}`]).status === 0;
}

// ---- Linux systemd -------------------------------------------------------

function systemdPath() {
  return path.join(os.homedir(), '.config', 'systemd', 'user', SYSTEMD_UNIT);
}

function systemdWrite() {
  const unit = `[Unit]
Description=VRAM Est guard service
After=network-online.target

[Service]
ExecStart="${workerPath()}"
Restart=always
RestartSec=5

[Install]
WantedBy=default.target
`;
  const file = systemdPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, unit);
  return file;
}

function systemdAvailable() {
  return run('systemctl', ['--version']).status === 0;
}

function systemdInstall() {
  systemdWrite();
  run('systemctl', ['--user', 'daemon-reload']);
  return run('systemctl', ['--user', 'enable', '--now', SYSTEMD_UNIT]).status === 0;
}

function systemdStop() {
  return run('systemctl', ['--user', 'disable', '--now', SYSTEMD_UNIT]).status === 0;
}

function systemdRunning() {
  return run('systemctl', ['--user', 'is-active', '--quiet', SYSTEMD_UNIT]).status === 0;
}

// ---- Windows Task Scheduler ---------------------------------------------

function windowsInstall() {
  run('schtasks', ['/Delete', '/TN', WINDOWS_TASK, '/F']);
  const result = run('schtasks', [
    '/Create',
    '/SC',
    'ONLOGON',
    '/TN',
    WINDOWS_TASK,
    '/TR',
    `"${workerPath()}"`,
    '/F',
  ]);
  if (result.status !== 0) return false;
  run('schtasks', ['/Run', '/TN', WINDOWS_TASK]);
  return true;
}

function windowsStop() {
  return run('schtasks', ['/Delete', '/TN', WINDOWS_TASK, '/F']).status === 0;
}

function windowsRunning() {
  return run('schtasks', ['/Query', '/TN', WINDOWS_TASK]).status === 0;
}

// ---- Detached process fallback ------------------------------------------

function spawnWorker() {
  const worker = workerPath();
  if (!fs.existsSync(worker)) return false;
  if (process.platform !== 'win32') fs.chmodSync(worker, 0o755);
  const child = spawn(worker, [], {
    cwd: guardDir(),
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();
  try {
    fs.writeFileSync(pidPath(), String(child.pid));
  } catch (e) {}
  return true;
}

function pidRunning() {
  try {
    const pid = Number(fs.readFileSync(pidPath(), 'utf8').trim());
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return false;
  }
}

// ---- Public API ----------------------------------------------------------

function installService() {
  if (!fs.existsSync(workerPath())) return false;
  if (process.env.VRAM_EST_NO_SERVICE === '1') return spawnWorker();
  if (process.platform === 'darwin') return launchdInstall();
  if (process.platform === 'linux') {
    return systemdAvailable() ? systemdInstall() : spawnWorker();
  }
  if (process.platform === 'win32') return windowsInstall();
  return spawnWorker();
}

function stopService() {
  let ok = false;
  if (process.platform === 'darwin') ok = launchdStop();
  else if (process.platform === 'linux') ok = systemdAvailable() ? systemdStop() : false;
  else if (process.platform === 'win32') ok = windowsStop();
  try {
    const pid = Number(fs.readFileSync(pidPath(), 'utf8').trim());
    process.kill(pid, 'SIGTERM');
    ok = true;
  } catch (e) {}
  try {
    fs.unlinkSync(pidPath());
  } catch (e) {}
  return ok;
}

function running() {
  if (process.platform === 'darwin') return launchdRunning() || pidRunning();
  if (process.platform === 'linux') {
    return (systemdAvailable() && systemdRunning()) || pidRunning();
  }
  if (process.platform === 'win32') return windowsRunning() || pidRunning();
  return pidRunning();
}

function serviceKind() {
  if (process.platform === 'darwin') return 'launchd';
  if (process.platform === 'linux') return systemdAvailable() ? 'systemd' : 'process';
  if (process.platform === 'win32') return 'schtasks';
  return 'process';
}

function servicePath() {
  if (process.platform === 'darwin') return launchdPath();
  if (process.platform === 'linux' && systemdAvailable()) return systemdPath();
  return null;
}

module.exports = {
  installService,
  stopService,
  running,
  serviceKind,
  servicePath,
  LABEL,
};
