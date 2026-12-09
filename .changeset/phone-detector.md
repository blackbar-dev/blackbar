---
'blackbar': minor
---

New PHONE detector. International numbers (`+` or `00`, known E.164 country code, at most 15 digits, exact lengths for +1, +41, +43, +44 and +49, `(0)` allowed) score 0.75. National forms score 0.6 and need typical grouping: US `(555) 010-0199`, `555-010-0199`, `555.010.0199`, and trunk-0 numbers for DE, AT, CH and UK (`030 1234567`, `030/1234567`, `(0113) 496 0555`). A number followed by one short extra group (`+49 171 1234567 18 Uhr`) or by a second number (`030 1234567 0171 2345678`) is still found. Numbers inside longer digit runs (IBAN tails, card numbers, dates) are skipped. National numbers right after an order label with a number word (`Bestellnummer`, `Rechnungs-Nr.`, `Kunden-ID`, `Order`) are skipped too, but `Kundenservice`, `Bestellhotline` and other hotline labels are not, and international numbers never are. New token `[PHONE_n]`; hint words such as `Tel`, `Telefon` and `phone` raise the score.
