---
'blackbar': minor
---

TAX_ID: hint words `Steuer-ID`, `IdNr` (also inside `Steuer-IdNr`), `Identifikationsnummer`, `Steueridentifikationsnummer` and `tax ID` raise the score by 0.2, so a grouped ID next to another digit group (0.6) passes `minScore: 0.7` again when a hint stands before it. Grouped IDs now also accept tab, thin space (U+2009), en dash (U+2013), non-breaking hyphen (U+2011) and full-width slash/hyphen (U+FF0F, U+FF0D) as separators, still one kind per ID.
