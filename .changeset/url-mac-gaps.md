---
'blackbar': patch
---

URL detector: a scheme URL glued to a preceding `.`, `-` or `/` is found now, and a scheme URL with a TLD outside the built-in list (or an IDN host) is redacted with score 0.7 instead of skipped. `zip` and `mov` are off the TLD list, so `www.archive.zip` is no link. MAC detector: a dash MAC after a word label (`device-00-1a-2b-3c-4d-5e`) is found; dash groups that read as date plus time (`26-12-07-10-30-00`) and file names are ignored, while digit-only MACs like `00-11-22-33-44-55` and a MAC before a glued sentence period are still found.
