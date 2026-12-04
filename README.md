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
  eigenvector, consistency check), group AHP (several decision-makers, weighted geometric mean),
  weighted least squares and LINMAP (both named in the textbook; procedures from Hwang & Yoon, 1981).
- **Ranking**: SAW, TOPSIS, ELECTRE, AHP (with sub-criteria, and the revised AHP that avoids rank
  reversal) and ANP (supermatrix, limit of odd powers), with any normalization (vector, linear,
  min–max, none); the textbook pairing is the default.
- **When methods disagree**: mean rank, Borda, Copeland and the partial order (Hasse diagram).
- **Weight sensitivity**: move one weight and watch the winners; stable range of every weight,
  drawn as bands with the most sensitive weight first.
- **Robustness**: Monte Carlo on all weights at once (±10/25/50%, 1,000 runs) with rank
  acceptability, and a rank reversal test that removes or copies each alternative (Example 1-11).
- **Method advisor**: four questions suggest ranking and weighting methods, with the reason for each.
- **AHP help**: for an inconsistent matrix (IR > 0.1), the single judgment change that fixes it,
  applied with one click; for group AHP, each decision maker's distance from the group.
- **Decision report**: one printable page with the recommendation, data, weights, rankings,
  robustness and caveats.
- **Solution**: numbered step cards with KaTeX formulas, highlighted tables, "the idea" of each method,
  a conclusion and score chart per method, print / PDF view.
- **Save and share**: save / open problem files, or copy a link that opens the same problem.
- **Study**: bilingual glossary of the chapter's key terms and a 25-question self-check quiz.
- **Rounding**: precise, or rounded at every step to 2–6 decimals (3 reproduces the textbook).
- Textbook examples 1-1 to 1-13 and practice problem 26 load with one click. Textbook misprints
  found while checking them are listed in `PLAN.md` (errata E1–E20).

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
