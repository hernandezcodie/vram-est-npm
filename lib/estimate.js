'use strict';

const WEIGHT_SUFFIXES = ['.safetensors', '.bin', '.pt', '.pth', '.gguf', '.msgpack'];
const DTYPE_BYTES = { fp32: 4.0, fp16: 2.0, int8: 1.0, int4: 0.5 };
const OVERHEAD = 1.2;
const REPO_ID = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/;
const TIMEOUT_MS = 15000;

function compute(weightBytes, dtype) {
  if (!Object.prototype.hasOwnProperty.call(DTYPE_BYTES, dtype)) {
    throw new Error(`dtype must be one of: ${Object.keys(DTYPE_BYTES).join(', ')}`);
  }
  const ratio = DTYPE_BYTES[dtype] / DTYPE_BYTES.fp32;
  return Math.trunc(weightBytes * ratio * OVERHEAD);
}

function humanBytes(value) {
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
  let size = Number(value);
  for (const unit of units) {
    if (size < 1024) return `${size.toFixed(2)} ${unit}`;
    size /= 1024;
  }
  return `${size.toFixed(2)} PiB`;
}

async function estimate(repoId, dtype = 'fp16') {
  if (!REPO_ID.test(repoId)) {
    throw new Error('repo_id must look like owner/name');
  }
  if (!Object.prototype.hasOwnProperty.call(DTYPE_BYTES, dtype)) {
    throw new Error(`dtype must be one of: ${Object.keys(DTYPE_BYTES).join(', ')}`);
  }

  const url = `https://huggingface.co/api/models/${repoId}?blobs=true`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response;
  try {
    response = await fetch(url, {
      headers: { 'User-Agent': 'vram-est' },
      signal: controller.signal,
    });
  } catch (exc) {
    if (exc.name === 'AbortError') throw new Error('HuggingFace Hub request timed out');
    throw exc;
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) {
    throw new Error(`HuggingFace Hub returned HTTP ${response.status}`);
  }
  const info = await response.json();

  let weightBytes = 0;
  let files = 0;
  for (const sibling of info.siblings || []) {
    const name = sibling.rfilename || '';
    if (WEIGHT_SUFFIXES.some((suffix) => name.endsWith(suffix))) {
      weightBytes += sibling.size || 0;
      files += 1;
    }
  }

  return {
    repo_id: repoId,
    dtype,
    weight_bytes: weightBytes,
    vram_bytes: compute(weightBytes, dtype),
    files,
  };
}

module.exports = {
  WEIGHT_SUFFIXES,
  DTYPE_BYTES,
  OVERHEAD,
  REPO_ID,
  compute,
  humanBytes,
  estimate,
};
