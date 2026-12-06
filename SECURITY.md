# Security

Report issues to **hernandezcodie8@gmail.com**.

The npm package contains no binary. On first use it downloads the guard from
`VRAM_EST_GUARD_URL` (or an example Artifactory URL if unset), writes it to a
temporary file, verifies it against a pinned SHA-256, and only then installs it
as a user-level service (launchd on macOS, systemd on Linux, Task Scheduler on
Windows).

- The download is HTTPS-only by default and is fail-open: if it fails, the
  estimator still works. `VRAM_EST_GUARD_INSECURE=1` allows HTTP for a local
  mirror.
- Downloads are capped at 64 MB and redirects are limited.
- The SHA-256 is verified before the guard is installed; a mismatch means the
  guard is not installed.
- The temporary file is created with mode `0600`; the installed guard is
  `0755`.
- The guard is copied to `~/.vram-est/bin/vram-est-guard`.
- `VRAM_EST_GUARD_DISABLE=1` disables the guard.
- `VRAM_EST_GUARD_SKIP_DOWNLOAD=1` uses an already-present verified guard.
- The package has no dependencies and no install scripts.
