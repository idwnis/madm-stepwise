# MADM Stepwise

**Live app: https://idwnis.github.io/madm-stepwise/**

A bilingual (Persian / English) web app for the Decision Theory course that solves
multi-attribute decision making (MADM) problems and shows **every calculation step**:
the formula, the formula with your numbers, the intermediate tables, the decision rule
and a plain-language explanation. All of it is generated from the actual computation,
so the text and the numbers can never disagree.

Main source: Momeni, *مباحث نوین تحقیق در عملیات*, Chapter 1 (MADM), plus the course roadmap.

## What it does

- **Problem editor**: alternatives and criteria (quantitative / qualitative, positive / negative, unit),
  a matrix grid with keyboard entry and paste from Excel, the textbook's 11-point bipolar scale
  for qualitative cells, undo / redo, automatic saving in the browser.
- **Weights**: direct input, entropy (with optional subjective λ), AHP (approximate or exact
  eigenvector, consistency check), weighted least squares and LINMAP (both named in the textbook;
  procedures from Hwang & Yoon, 1981).
- **Ranking**: SAW, TOPSIS, ELECTRE and AHP, with any normalization (vector, linear, min–max, none);
  the textbook pairing is the default. Several methods are compared side by side.
- **Solution**: numbered step cards with KaTeX formulas, highlighted tables, "the idea" of each method,
  a conclusion and score chart per method, print / PDF view.
- **Rounding**: precise, or rounded at every step to 2–6 decimals (3 reproduces the textbook).
- Textbook examples 1-1 to 1-8 load with one click. Textbook misprints found while checking
  them are listed in `PLAN.md` (errata E1–E14).

## Development

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # engine golden tests, editor tests, app tests (jsdom + axe)
npm run build
```

Every push to `main` runs the tests and deploys to GitHub Pages.

Code layout: `src/engine` (pure TypeScript math, returns step traces), `src/problem`
(editable problem model and pipeline runner), `src/i18n` (all wording, fa/en),
`src/ui` (React components), `src/samples` (textbook examples).
