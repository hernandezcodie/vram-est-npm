# Privacy

vram-est reads public model metadata from the HuggingFace Hub. It does not read
your files or send your source code anywhere.

The guard sends only an installation id, version, platform, timestamp, and
local counts. It never sends file contents or secret values.

The guard is downloaded from `VRAM_EST_GUARD_URL`; the npm package itself has no
hardcoded internal domain.
