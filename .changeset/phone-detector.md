---
'blackbar': minor
---

New PHONE detector. International numbers (`+` or `00`, known E.164 country code, at most 15 digits, exact lengths for +1, +41, +43, +44 and +49, `(0)` allowed) score 0.75. National forms score 0.6 and need typical grouping: US `(555) 010-0199`, `555-010-0199`, `555.010.0199`, and trunk-0 numbers for DE, AT, CH and UK (`030 1234567`, `030/1234567`, `(0113) 496 0555`). Numbers next to another digit group (IBAN tails, card numbers, dates) and numbers right after an order or invoice label are skipped. New token `[PHONE_n]`; hint words such as `Tel`, `Telefon` and `phone` raise the score.
