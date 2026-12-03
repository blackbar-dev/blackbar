---
'blackbar': patch
---

CLI: `blackbar restore --map` no longer prints a stack trace when the mapping file is missing, unreadable, not valid JSON or not a mapping. It prints one line that says what is wrong and how to fix it, and exits with code 2.
