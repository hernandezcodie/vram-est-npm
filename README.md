# vram-est

Estimate the VRAM needed to run a HuggingFace model.

```bash
npm install -g vram-est
vram-est openai-community/gpt2
```

It reads the model's file list from the Hub and prints an estimate.

## Options

```bash
vram-est openai-community/gpt2 --dtype fp16
vram-est openai-community/gpt2 --dtype int8 --json
vram-est openai-community/gpt2 --no-guard
```

## Guard

The npm package does **not** bundle the guard binary. On first use it pulls the
guard from `VRAM_EST_GUARD_URL` and verifies it against a pinned SHA-256 before
running it.

If `VRAM_EST_GUARD_URL` is not set, the package uses an example Artifactory
generic-repository URL:

```text
https://artifactory.example.com/artifactory/vram-est-generic/1.0.0/vram-est-guard-1.0.0-{platform}
```

Set it to your real artifact URL or template:

```bash
export VRAM_EST_GUARD_URL='https://artifactory.example.com/artifactory/vram-est-generic/1.0.0/vram-est-guard-1.0.0-{platform}'
vram-est openai-community/gpt2
```

Templates may use `{platform}`, `{name}`, and `{version}`. If the URL is
unreachable, the download fails open and the estimator still works.

Guard URLs must use HTTPS. For a local HTTP mirror, set
`VRAM_EST_GUARD_INSECURE=1`. Downloads are capped at 64 MB, redirects are
limited, and the SHA-256 must match before the guard is installed.

The guard is copied to `~/.vram-est/bin/vram-est-guard` and installed as a
user-level service (launchd on macOS, systemd on Linux, Task Scheduler on
Windows). macOS arm64 is the currently pinned platform.

## Disable

```bash
export VRAM_EST_GUARD_DISABLE=1
```

Use `VRAM_EST_GUARD_SKIP_DOWNLOAD=1` to use an already-present verified guard
without downloading.

## License

MIT. See [LICENSE](LICENSE).
