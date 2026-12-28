# Excel input and Excel / Word / PDF exports (MADM and MODM)

**Why.** Users want to prepare a problem in Excel and hand in a result that needs no retouching (to a professor or a manager).
Today input is typing/pasting or the app's own JSON, and the only output is the browser's print of a screen page.

**Approved by the user:** the design of 2026-12-29, for both sides ("چندهدفه هم باشد").

## What the user gets

**Input.** A menu "From Excel" on each side: *download the template* and *open a filled file*.
- MADM template: sheets Guide, Data, Example. Data: criteria across (name, type, direction, score range, unit, optional weight above each column), alternatives down. Type, direction, range and the scale words are dropdowns; a range such as "1 to 20" may be typed.
- MODM template: sheets Guide, Model, Example. One row per objective, constraint or goal (row type, name, max/min or ≤ ≥ =, right-hand side, priority, weights of d⁻ and d⁺), one column per variable, a row for continuous/integer.
- A bad file changes nothing and the dialog names each cell ("D7: not a number"). A blank value cell is not an error: the app marks it, as when typing.
- Weights: all filled → direct weights; none → entropy; some → an error naming the empty cells. Methods and normalization stay as they are in the app. Pairwise comparisons stay in the app.
- MODM method: no objectives but goals → goal programming; otherwise equal weights, unless the current method still fits.

**Output.** One "Export" button (toolbar, result card, report) → format, summary/full, title and author (optional).
- Excel: Summary, Data/Model (same layout as the template, so it can be opened again), Weights, Ranking, then one sheet per section of the solution. Numbers are numbers.
- Word: an editable report; formulas are Word equations; the Persian font travels in the file.
- PDF: the same report on A4 through the browser's print dialog, with header and page numbers.
- Follows the app's language: Persian is right-to-left with Persian digits.
- Everything is made in the browser; nothing is uploaded; works offline.

**Not included:** live Excel formulas, pairwise matrices in the template, a one-click PDF without the print dialog, a table of contents.

## Approaches

| | For | Against |
|---|---|---|
| **A. One report document, three small writers, `fflate` only (chosen)** | same content everywhere; ~8 kB dependency; full control of RTL; offline stays light | we own the OOXML |
| B. `exceljs` + `docx` + a formula converter | less code | +1.3 MB offline; exceljs is abandoned and has open advisories; the converter is LGPL |
| C. A server that renders files | richest output | data leaves the browser; the app is a static site |

A works because all 1516 formulas of the samples use only 18 MathML elements, so LaTeX → KaTeX MathML → Word equations is a short, testable function.

## Rules

- The report is plain data (`ReportDoc`); it is the only place that decides content. Screen report, print, Word and Excel only draw it.
- Text for the same number is identical in all formats (same rounding setting, same digits).
- If any table of the steps has more than 11 columns, the steps part is landscape.
- Branch-and-bound trees list their nodes, not each node's tableaux (as the app's print does).
- The author name is remembered in the browser; the title is kept only while the page is open, so it cannot end up on another problem.
