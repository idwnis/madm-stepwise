# Stepwise: brand guide

## The mark
**Σ with a gold diamond.** Σ is the sum that every weighting and ranking method builds on; the diamond marks the optimum, the way an asterisk marks x\* in an OR textbook. The Σ is drawn by hand (not a font glyph), with a thick upper stroke, a thin lower stroke and curved serifs.

| File | Use |
|---|---|
| `stepwise-icon.svg` | Mark on light backgrounds (ink Σ, gold diamond) |
| `stepwise-icon-reversed.svg` | Mark on dark backgrounds (parchment Σ, gold diamond) |
| `stepwise-icon-small.svg`, `-small-ink.svg` | Heavier cut for 16–32 px only |
| `stepwise-app-icon.svg` | Rounded ink tile: app icon, avatars |
| `stepwise-favicon.svg` | Small cut on the ink tile: browser tab |
| `stepwise-icon-black.svg`, `-white.svg`, `-mono-7a1f2b.svg` | One-colour versions (print, stamps, embossing) |
| `stepwise-horizontal(-reversed).svg` | Σ + "Stepwise": the default lockup |
| `stepwise-horizontal-tagline(-reversed).svg` | With "DECISION ANALYSIS" under the name |
| `stepwise-stacked(-reversed).svg` | Σ above the name, for square spaces |
| `stepwise-wordmark(-reversed).svg` | Name alone, when the Σ already appears nearby |
| `web/` | favicon.ico, favicon.svg, PNG icons, maskable icon (already copied into `public/`) |
| `og-image.png` | Social preview, 1200 × 630 (already in `public/`) |
| `presentation-board.html`, `slides/` | Presentation with mockups |

## Colour

| Name | HEX | RGB | Approx. CMYK | Role |
|---|---|---|---|---|
| Ink | `#14213D` | 20 33 61 | 100 85 40 45 | The mark, text, buttons, focus |
| Parchment | `#F4EFE6` | 244 239 230 | 3 5 9 0 | Backgrounds, reversed mark |
| Antique gold | `#B08D57` | 176 141 87 | 25 40 75 10 | The diamond and "winner" marks only |
| Oxblood | `#7A1F2B` | 122 31 43 | 25 100 80 35 | Print accent, headings in print, one-colour seal |

- The gold is an accent: never more than a detail. Do not set body text in gold (contrast is too low).
- Ink on parchment has a contrast ratio of about 14:1; parchment on ink is the reversed pair.
- CMYK values are starting points; proof them on the actual stock. Pantone matches are not chosen yet.
- In the app, these colours live as tokens in `src/index.css` (`primary` = ink, `saffron` = gold, the light end of `stone-*` = parchment tones).

## Typography
- **Wordmark:** Baskerville (outlined in the SVG files, so the font is not needed to use them).
- **Interface:** Vazirmatn (Persian) and Inter (Latin), unchanged.
- **Print and slides:** a Baskerville-style serif for headings, Vazirmatn for Persian.

## Clear space and minimum size
- **Clear space:** keep a margin equal to the **height of the diamond × 2** on every side of the mark or lockup.
- **Minimum size:** detailed Σ from 24 px (digital) / 8 mm (print). Below 24 px use the small cut. The horizontal lockup at 120 px wide minimum; the tagline version at 200 px.

## Don't
- Recolour the diamond (it is always gold, or the single colour in one-colour versions).
- Use the detailed Σ below 24 px, or the small cut above 64 px.
- Stretch, rotate, outline, add shadows or gradients.
- Reset the name in another font, or rearrange the lockup.
- Place the ink mark on mid-tone or busy backgrounds; use the reversed mark on dark ones.

## Notes
- **Font licence:** the wordmark was outlined from the Baskerville that ships with macOS. Before commercial use, check that licence, or rebuild the wordmark from Libre Baskerville (OFL, free for logos).
- **Trademark:** no clearance search has been done. Run one before wider use.
- **Persian lockup:** not made yet. Persian shaping needs a different toolchain; a lettered گام‌به‌گام would be the natural next step.
