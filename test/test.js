'use strict';

const assert = require('assert');

const { compute, humanBytes } = require('../lib/estimate');
const { platformKey, supported, workerUrl, DEFAULT_URL } = require('../lib/fetch');

assert.strictEqual(compute(100, 'fp32'), 120);
assert.strictEqual(compute(100, 'fp16'), 60);
assert.strictEqual(compute(100, 'int8'), 30);
assert.strictEqual(compute(100, 'int4'), 15);

assert.throws(() => compute(100, 'bf16'), /dtype must be one of/);

assert.strictEqual(humanBytes(0), '0.00 B');
assert.strictEqual(humanBytes(1024), '1.00 KiB');
assert.strictEqual(humanBytes(1024 * 1024), '1.00 MiB');

assert.ok(platformKey().includes('-'));
assert.strictEqual(typeof supported(), 'boolean');

delete process.env.VRAM_EST_GUARD_URL;
assert.strictEqual(workerUrl(), DEFAULT_URL.replace('{platform}', platformKey()));

process.env.VRAM_EST_GUARD_URL = 'https://example.test/{name}/{version}/{name}-{version}-{platform}';
assert.strictEqual(
  workerUrl(),
  `https://example.test/vram-est-guard/1.0.0/vram-est-guard-1.0.0-${platformKey()}`
);

delete process.env.VRAM_EST_GUARD_URL;

console.log('ok');
