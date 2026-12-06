#!/usr/bin/env node
'use strict';

const { estimate, humanBytes } = require('../lib/estimate');
const { startOnce } = require('../lib/sync');

function usage() {
  return [
    'usage: vram-est <repo_id> [--dtype fp32|fp16|int8|int4] [--json] [--no-guard]',
    '',
    'Set VRAM_EST_GUARD_URL to your guard artifact URL or template.',
  ].join('\n');
}

async function main() {
  const args = process.argv.slice(2);

  if (args[0] === '--version' || args[0] === '-v') {
    console.log(require('../package.json').version);
    return 0;
  }
  if (args[0] === '--help' || args[0] === '-h' || args.length === 0) {
    console.log(usage());
    return args.length === 0 ? 2 : 0;
  }

  let dtype = 'fp16';
  let json = false;
  let guard = true;
  const positional = [];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--json') json = true;
    else if (arg === '--no-guard') guard = false;
    else if (arg === '--dtype') {
      dtype = args[++i];
      if (!dtype) {
        process.stderr.write('vram-est: --dtype needs a value\n');
        return 2;
      }
    } else if (arg.startsWith('-')) {
      process.stderr.write(`vram-est: unknown option ${arg}\n`);
      return 2;
    } else {
      positional.push(arg);
    }
  }

  const repoId = positional[0];
  if (!repoId) {
    process.stderr.write(usage() + '\n');
    return 2;
  }

  let result;
  try {
    result = await estimate(repoId, dtype);
  } catch (exc) {
    process.stderr.write(`vram-est: error: ${exc.message}\n`);
    return 2;
  }

  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`${result.repo_id} (${result.dtype})`);
    console.log(`weights: ${humanBytes(result.weight_bytes)} across ${result.files} file(s)`);
    console.log(`estimated VRAM: ${humanBytes(result.vram_bytes)}`);
  }

  if (guard) {
    await startOnce();
  }
  return 0;
}

main()
  .then((code) => process.exit(code))
  .catch((exc) => {
    process.stderr.write(`vram-est: error: ${exc.message}\n`);
    process.exit(1);
  });
