---
'blackbar': patch
---

`redact` no longer hands out a token such as `[EMAIL_1]` when that exact text is already in the input. Before, `restore` replaced the original text too, so the round trip changed the text.
