# Decision Theory Web App — Analysis & Development Plan

Status: **approved 2026-12-04. Phases 0–6 done: engine (preprocessing, entropy/AHP/least-squares/LINMAP weights, SAW/TOPSIS/ELECTRE/AHP ranking, comparison), app shell (fa/en, RTL/LTR, precise/rounded) and the problem editor (alternatives/criteria editor, matrix grid with keyboard entry and Excel paste, qualitative dropdowns, pairwise editor with reciprocal enforcement and live IR, weights and methods choice, live validation, undo/redo, autosave, textbook samples, mobile bottom navigation) and the solution view (plain-language conclusion and score chart per method, agreement check, “the idea” panel per method from the textbook, contents navigation, expand/collapse all, rounding switch, subscripted symbols); print / PDF view, bundle split (KaTeX loads with the solution), app-level tests with axe accessibility checks, GitHub Pages deployment at https://idwnis.github.io/madm-stepwise/; Phase 7 done: rank aggregation (mean rank, Borda, Copeland, partial order with Hasse diagram), group AHP (weighted geometric mean of several decision-makers), revised AHP (rank reversal fix), weight sensitivity (live slider and stable ranges), save/open JSON files and shareable links; Phase 8 done: hierarchical AHP with sub-criteria (Ex 1-9 sample, only the needed matrix columns are read), bilingual glossary (the 22 terms of §1-12 plus 8 the app uses, searchable, linked to the editor), a 25-question self-check quiz on the topics of §1-13 (written for the app, with explanations; progress saved), practice problem 26 as a sample; ANP (Ex 1-12/1-13: supermatrix from criteria-by-alternative and alternative-by-criterion weights, limit over odd powers, AHP vs ANP sample). All planned phases are done; 121 tests passing.**

## Decisions (approved by the user, 2026-12-04)
| Q | Decision |
|---|---|
| Q1 Scope | **Book + roadmap combined; the textbook is the main source.** Whole Chapter 1, phased (MVP = roadmap methods). |
| Q2 Risk/uncertainty | Excluded (not in sources). |
| Q3 LINMAP & least squares | **Implement them** even though the book only names them. Source: Hwang & Yoon (1981), cited in T. Labelled in the UI as "named in the textbook; procedure from Hwang & Yoon (1981)". |
| Q4 Eigenvector | Book's approximate method by default; exact eigenvector shown as a comparison. |
| Q5 Linear norm, negative criteria | Follow the book literally (`min/a` when criteria are mixed, `1 − a/max` when all are negative), with a user override. |
| Q6 Rounding | **User option: "Precise" (full precision) or "Rounded" (intermediate results rounded to k decimals, default 3, which reproduces the book's numbers).** |
| Q7 ELECTRE | Use the worked example's "row outranks column" reading; also show the kernel / partial order. |
| Q8 Digits | Persian digits in prose and tables, Latin digits inside formulas. |
| Q9 Method × normalization | **Students mix freely.** The book's pairing is preselected and marked "textbook default". |
| Q10 Roadmap p.2 | Treated as the book's 11-point bipolar scale. |
| Q11 Deployment | Static public site, no accounts. |

Release placement of the "named only" methods: weighted least squares goes in Phase 1 (closed-form linear system), LINMAP in Phase 2 (needs a small LP solver).
Sources analysed:

- **R** = `roadmap_decision_theory_en.pdf` (2 pages, course roadmap)
- **T** = `CamScanner 11-26-2026 10.46.pdf` (46 scanned two-page spreads = textbook pp. 1–91). It is Chapter 1 *"تصمیم‌گیری چندشاخصه (MADM)"* of *مباحث نوین تحقیق در عملیات* (Momeni), plus the first page of Chapter 2 (MODM). Page numbers below (T p.xx) are the printed book page numbers.

Legend used throughout: **[V]** verified in the sources · **[R]** my recommendation · **[A]** assumption that needs your confirmation · **[?]** open question.

---

## Implementation notes: behaviour not fixed by the book (Phase 2)
These are labelled in the step-by-step output so students can tell them apart from textbook rules.
- **Mixing normalizations (Q9):** linear and min–max make every criterion "larger is better". After vector normalization (or none), each ranking method handles negative criteria itself: TOPSIS and ELECTRE do this as the book describes. SAW subtracts the terms of negative criteria (`S = Σ_{J+} w n − Σ_{J−} w n`), which is a non-textbook extension.
- **Supplied weights** that sum to 1 within ±0.005 (e.g. the book's rounded weights summing to 1.001) are used as given; otherwise they are rescaled to Σ = 1 with a warning.
- **ELECTRE ranking:** the book stops at the matrix F. The app also derives a complete ranking from net dominance (wins − losses in F) and reports the kernel (alternatives not outranked by any other).
- **AHP quantitative criteria:** values are normalized to sum 1, using 1/x for a negative criterion (T p.52–53, p.66).
- **LINMAP:** solved with a built-in two-phase simplex. If the decision maker's preferences push the ideal point to infinity (w_j = 0, v_j ≠ 0), the criterion is reported with x*ⱼ = ±∞ and acts linearly. A pure preference cycle makes the problem infeasible and is reported as such.
- **Ties** get competition ranking (1, 2, 2, 4) and are highlighted.

## A. Source material analysis

### A.1 Roadmap (R)
R defines the course scope as **Multi-Attribute Decision Making (MADM)** only. Multi-objective (MODM) is drawn greyed-out and labelled *"outside this section"*. It is a 5-step pipeline:

| Step | Roadmap content |
|---|---|
| 1 Identify attributes | type: qualitative / quantitative; direction: positive / negative |
| 2 Convert qualitative → quantitative | — |
| 3 Normalization | Vector · Linear · Fuzzy |
| 4 Attribute weights | Entropy · LINMAP · Least squares · Eigenvector |
| 5 Ranking models | SAW · TOPSIS · ELECTRE · AHP |
| → | Alternatives A1…An → prioritise and choose the best |

Page 2 (*"Linear Normalization with NPS"*) shows a 0–10 scale: positive attribute 0→10, negative attribute 10→0.

### A.2 Textbook chapter (T), section by section

| § | Topic | Pages | What it gives us |
|---|---|---|---|
| 1-1…1-3 | Decision making, MCDM = MODM + MADM | 1–5 | Background and terminology only |
| 1-4 | Decision matrix `D = [a_ij]`, m alternatives × n criteria, positive (c⁺) / negative (c⁻) criteria | 5–7 | **Example 1-1** (student choosing among 4 jobs, 5 criteria) |
| 1-5 | Qualitative → quantitative: **11-point bipolar interval scale** | 7–9 | Positive: very low=1, low=3, medium=5, high=7, very high=9. Negative: reversed (very high=1 … very low=9). Intermediate even values allowed (e.g. "relatively high"=4 in Table 1-3). Three interval-scale assumptions are stated. **A negative qualitative criterion becomes positive after conversion.** |
| 1-6 | Normalization: (a) vector/norm, (b) linear, (c) "fuzzy" (min–max) | 9–13 | Formulas plus **Examples 1-2 and 1-3** with full tables |
| 1-7 | Weights: lists Entropy, LINMAP, weighted least squares, eigenvector (= AHP). **Only Entropy is developed here**; eigenvector is deferred to AHP §1-8-4 | 13–20 | Entropy in 5 steps, including adjustment by subjective weights λ. **Example 1-4** |
| 1-8-1 | SAW | 21–24 | **Example 1-5** (3 computer systems) |
| 1-8-2 | TOPSIS | 24–30 | **Example 1-6** (3 cars, 4 criteria) |
| 1-8-3 | ELECTRE (8 steps: N, V, concordance/discordance sets, I, NI, H, G, F) | 30–39 | **Example 1-7** (same data as 1-6) |
| 1-8-4 | AHP: hierarchy, Saaty 1–9 scale, approximate weights (column-normalise then average rows), consistency (WSV, CV, λmax, II, IR, IRI table n=1…10), IR ≤ 0.10 | 40–57 | **Example 1-8** (car purchase: 4 criteria, 3 alternatives). **Example 1-9** (city choice: 5 criteria, 2 with sub-criteria, 2 quantitative criteria handled by inversion and normalization) |
| 1-8-5 | Group AHP: geometric mean of the experts' judgements, optionally weighted | 57–59 | **Example 1-10** |
| 1-8-6 | Revised AHP (Belton & Gear): divide by the column max instead of the column sum | 59–63 | **Example 1-11** (rank reversal) |
| 1-8-7 | ANP: supermatrix, `W = lim W^(2k+1)` | 63–73 | **Examples 1-12 and 1-13** |
| 1-9 | Aggregation when methods disagree: mean rank, Borda, Copeland | 73–76 | **Examples 1-14, 1-15 and 1-16** |
| 1-10 | Merging rankings into a partial order (Poset) | 77 | Same data |
| 1-11…1-13 | Summary, glossary (fa↔en), 25 test questions with an answer key, problems 26–37 | 78–90 | Ready-made bilingual glossary, quiz bank and practice problems |
| Ch. 2 | MODM introduction (1 page) | 91 | Out of scope per R |

### A.3 How this sets the scope
- **In scope [V]:** the full MADM pipeline of R, implemented with T's definitions.
- **Beyond R but in T [?]:** hierarchical AHP, group AHP, revised AHP, ANP, rank aggregation, Poset. See Q1.
- **Requested in your brief but absent from both sources [?]:** payoff/cost matrices with *states of nature* and *probabilities* (decision under risk/uncertainty: maximax, Laplace, Hurwicz, expected value, regret…). Neither source contains these, so per your accuracy rule **I will not implement them** unless you supply the source. See Q2.
- **Named in R but not defined in T [?]:** LINMAP and least-squares weighting. T only names them (p.13). There are no formulas or examples. See Q3.

### A.4 Verification of the textbook's worked examples
I recomputed Examples 1-2 to 1-8 and 1-11 independently. **All of them reproduce to within the textbook's 3-decimal rounding.** These become the engine's golden tests. Findings:

| # | Finding | Impact |
|---|---|---|
| E1 | T rounds intermediate values to 3 decimals ("at least 3 decimals", p.47). Exact computation gives e.g. ELECTRE NI₁₂ = 0.300 vs printed 0.303, and TOPSIS CL₁ = 0.841 vs printed 0.838. | Needs a rounding policy (Q6) |
| E2 | Example 1-6 entropy table prints d₁ = 0.035. The correct value is 0.040; the printed weight w₁ = 0.305 is consistent with 0.040. | Misprint. The test uses the correct value |
| E3 | Example 1-4, step 5 table lists columns as 5…1 (reversed), but the values match λ = (0.1, 0.2, 0.15, 0.3, 0.25) for C1…C5. | Layout only |
| E4 | TOPSIS d±: the summation index is printed `j=1..m`; it should be `j=1..n` (over criteria). | Notation typo. The app shows the corrected form with a note |
| E5 | ELECTRE: the final-choice rule (p.34) reads "F_lk = 1 for at least one l and F_kl = 0 for all l", which appears to be reversed. The worked example uses "row dominates column": F = [[–,1,1],[0,–,1],[0,0,–]] ⇒ A1 > A2 > A3. | I implement the example's interpretation and show a note (Q7) |
| E6 | "Eigenvector" in AHP is computed in T by the **approximate** method (normalise columns, then average rows). The exact principal eigenvector differs slightly (0.4769 vs 0.4764 for "capacity"). | Q4 |
| E7 | Linear normalization of a negative criterion gives two formulas: `1 − a/max` (when all criteria are negative) and `min/a` (when criteria are mixed). The examples use `min/a`. | Q5 |
| E8 | The ANP supermatrix in Example 1-13 is bipartite and oscillates. T therefore uses odd powers, `lim W^(2k+1)`; problem 36 uses W¹³⁷. | The engine detects periodicity and follows T |
| E10 | Example 1-4, step 5: the book prints w'₅ = 0.087; recomputation gives 0.088 (rounded) or 0.086 (precise). | Tested with 2e-3 tolerance |
| E11 | Example 1-4, step 1: p₄₁ = 30/77 = 0.3896 is printed as 0.389 (should be 0.390). The later E, d and w values are unaffected. | Misprint |
| E12 | Example 1-8: w₄ = mean(.083, .087, .032, .067) = 0.06725 → 0.067, but the book prints 0.068 and uses it in the consistency check (Σw = 1.002). | The engine gives 0.067; the test continues from the book's weights |
| E13 | Example 1-8: WSV₃ is printed 0.836; the book's own CV₃ = 4.172 = 0.826/0.198, so it is a typo for 0.826. The exact value 0.8265 is a rounding tie: half-up gives 0.827 and λmax/II/IR 4.155/0.052/0.058 instead of 4.153/0.051/0.057. The verdict (consistent) is the same. | Standard half-up rounding kept |
| E14 | Example 1-6 (TOPSIS): the book prints d₃⁻ = 0.055 and CL₃ = 0.225. From its own V, d₃⁻ = √(0.021² + 0.050²) = 0.054, so CL₃ = 0.222. The ranking is unchanged. | Misprint |
| E15 | Example 1-10 (group AHP): the book prints x′₁₃ = 0.288. The geometric mean of the experts' values gives 0.289. | Rounding |
| E16 | Example 1-9, Table 1-26 (climate): the book prints w_A = 0.236. The column sums to 1 only with 0.263, which the matrix gives and Table 1-31 uses. | Misprint |
| E17 | Example 1-9, Table 1-27 (urban transport): the book prints a_BC = 1/3 although a_CB = 8. With the reciprocal 1/8 the matrix gives the printed weights. | Misprint |
| E18 | Example 1-9: Table 1-24 prints IR = 0.071 for the high-school matrix, Table 1-29 prints 0.181. The matrix gives 0.181, so it is inconsistent (> 0.10); the app flags it. | Misprint |
| E19 | Example 1-9, Table 1-31: the header swaps the weights of climate (0.299) and education (0.089) from Table 1-30, giving 0.388 / 0.269 / 0.223 / 0.119. With the correct weights the scores are 0.338 / 0.330 / 0.216 / 0.116; the ranking A > B > C > D is unchanged. | Calculation error |
| E20 | Example 1-13: the matrix printed as W³ has identical columns (0.88 / 0.12 and 0.63 / 0.37). W³ itself still differs by column (0.880 / 0.875, 0.624 / 0.638); the printed values are the limit lim W^(2k+1) = 0.878 / 0.122 / 0.626 / 0.374 rounded. The conclusion (A) is unchanged. | Presentation |
| E9 | T never addresses entropy with a value of 0 (`ln 0`) or negative values, a zero column in vector normalization, `max = min` in min–max, or ties in rankings. | Validation rules are in B.3 [R] |

---

## B. Method inventory

Notation: `a_ij` is the quantified matrix, m alternatives (i), n criteria (j), `J⁺`/`J⁻` are the positive/negative criteria, and `w_j` are the weights with Σw = 1.

### B.1 Preprocessing
| Method | Inputs | Formula / procedure (T) | Output | Ref |
|---|---|---|---|---|
| Qualitative → quantitative | label per cell, criterion direction | 11-point bipolar scale. Positive: VL=1, L=3, M=5, H=7, VH=9. Negative: VH=1, H=3, M=5, L=7, VL=9. Intermediate values 2,4,6,8 are allowed. The criterion is then treated as positive. | numeric matrix | T 1-5, p.7–9; R step 2 |
| Vector (norm) normalization | a, | `n_ij = a_ij / √(Σ_i a_ij²)` (direction not applied here; handled later in TOPSIS/ELECTRE ideals and sets) | N | T p.9–10, Ex 1-2 |
| Linear normalization | a, directions | `j∈J⁺: n_ij = a_ij / max_i a_ij`; `j∈J⁻: n_ij = min_i a_ij / a_ij` (mixed case) or `1 − a_ij/max_i a_ij` (all-negative case) | N ∈ (0,1] | T p.10–12, Ex 1-3 |
| "Fuzzy" (min–max) normalization | a, directions | `J⁺: (a_ij − min)/(max − min)`; `J⁻: (max − a_ij)/(max − min)` | N ∈ [0,1] | T p.12–13 (no example) |

### B.2 Weighting
| Method | Inputs | Procedure (T) | Output | Ref |
|---|---|---|---|---|
| Entropy (Shannon) | quantified matrix (raw, **not** normalized; direction is irrelevant, per T p.16), optional λ | 1) `p_ij = a_ij/Σ_i a_ij` 2) `E_j = −k Σ_i p_ij ln p_ij`, `k = 1/ln m` 3) `d_j = 1 − E_j` 4) `w_j = d_j/Σd` 5) optional `w'_j = λ_j w_j / Σ λ_j w_j` | w, E, d | T p.13–20, Ex 1-4 |
| AHP / eigenvector (approximate) | n×n reciprocal pairwise matrix on the Saaty 1–9 scale | normalise each column by its sum, then w = row mean | w | T p.42–48, Ex 1-8 |
| AHP consistency | pairwise matrix, w | `WSV = D·w`; `CV_i = WSV_i/w_i`; `λmax = mean(CV)`; `II = (λmax−n)/(n−1)`; `IR = II/IRI(n)`, IRI = {1:0, 2:0, 3:.58, 4:.90, 5:1.12, 6:1.24, 7:1.32, 8:1.41, 9:1.45, 10:1.51}; acceptable if IR ≤ 0.10 | λmax, II, IR, verdict | T p.43–44, 50–51 |
| Direct / subjective weights | user values | normalised to Σ = 1 | w | T p.16, problems |
| LINMAP (Srinivasan & Shocker; Hwang & Yoon 1981) | quantified matrix, the decision maker's set Ω of ordered pairs (k,l) meaning "A_k preferred to A_l" | Squared weighted distance to an unknown ideal x*: `S_i = Σ_j w_j (r_ij − x*_j)²`. Poorness `B = Σ_{(k,l)∈Ω} max(0, S_l − S_k)`, goodness `G = Σ max(0, S_k − S_l)`. LP: min `Σ z_kl` s.t. `S_l − S_k + z_kl ≥ 0`, `z_kl ≥ 0`, `G − B = h` (h = 1), `w_j ≥ 0`; variables w_j and `v_j = w_j x*_j`. Recover `x*_j = v_j/w_j`, then normalise w to Σ = 1. | w, ideal x* | Hwang & Yoon (1981) pp. 82–99; named in T p.13 |
| Weighted least squares (Chu, Kalaba & Spingarn 1979; Hwang & Yoon 1981) | n×n pairwise matrix `a_ij` | minimise `Σ_i Σ_j (a_ij w_j − w_i)²` s.t. `Σ w_i = 1`. Lagrange conditions give the linear system `2Bw + λe = 0`, `eᵀw = 1`, with `B_ll = Σ_{i≠l} a_il² + (n−1)`, `B_lm = −(a_lm + a_ml)` (l≠m); solved directly | w | Hwang & Yoon (1981) pp. 52–54; named in T p.13 |

### B.3 Ranking models
| Method | Inputs | Procedure (T) | Decision rule | Ref |
|---|---|---|---|---|
| SAW | quantified a, w | linear normalization → `S_i = Σ_j n_ij w_j` | `A* = argmax S_i`; ranking by S | T p.21–24, Ex 1-5 (A2 .740 > A3 .706 > A1 .538) |
| TOPSIS | a, w, directions | 1) vector N 2) `V = N·diag(w)` 3) `V⁺_j` = max (J⁺) or min (J⁻); `V⁻_j` the opposite 4) `d_i± = √Σ_j (v_ij − v_j±)²` 5) `CL_i = d_i⁻/(d_i⁻ + d_i⁺)` | rank by CL, descending | T p.24–30, Ex 1-6 (A1 > A2 > A3) |
| ELECTRE (T's version) | a, w, directions | 1) vector N 2) V 3) `S_kl = {j : v_kj ≥ v_lj}` for J⁺, `≤` for J⁻; `D_kl` = the complement (strict) 4) `I_kl = Σ_{j∈S_kl} w_j` 5) `NI_kl = max_{j∈D_kl}|v_kj−v_lj| / max_{all j}|v_kj−v_lj|` 6) `Ī = ΣI/m(m−1)`, `H_kl = [I_kl ≥ Ī]` 7) `N̄I = ΣNI/m(m−1)`, `G_kl = [NI_kl < N̄I]` 8) `F = H∘G` | outranking graph F; ranking or kernel (non-dominated set); may produce a partial order | T p.30–39, Ex 1-7 (A1 > A2 > A3) |
| AHP (full) | hierarchy (goal, criteria, optional sub-criteria, alternatives); pairwise matrices at each node, or quantitative data inverted and normalised | local weights per node (B.2) plus consistency per matrix; global weight = Σ (criterion weight × local alternative weight), multiplied through the hierarchy levels | rank by global weight | T p.40–57, Ex 1-8 (G .381 > R .316 > E .303), Ex 1-9 (hierarchical) |
| Group AHP | k experts' matrices, optional expert weights | `x'_ij = (Π_l x_ijl)^(1/k)`, or weighted `(Π x_ijl^{m_l})^(1/Σm_l)`, then AHP | — | T p.57–59, Ex 1-10 |
| Revised AHP | as AHP | normalise by the column **max** instead of the sum | — | T p.59–63, Ex 1-11 |
| ANP (supermatrix) | clusters, local priority vectors (from pairwise comparisons) | build column-stochastic supermatrix W; limit `lim W^(2k+1)` (odd powers if periodic) | limit priorities | T p.63–73, Ex 1-12/1-13 |

### B.4 Aggregating several methods' rankings
| Method | Rule | Ref |
|---|---|---|
| Mean rank | average of each alternative's rank across methods; lower is better | T p.73–74, Ex 1-14 |
| Borda | pairwise majority matrix (M = row wins, X = row loses or ties); score = number of M in the row (ΣC) | T p.74–76, Ex 1-15 |
| Copeland | ΣC (wins) − ΣR (losses) | T p.76, Ex 1-16 |
| Poset merge | the intersection of the linear orders produced → partial order (Hasse diagram) | T p.77 |

### B.5 Cross-cutting edge cases and validation [R, derived from the math]
- Entropy: all `a_ij` must be ≥ 0 and each column sum must be > 0. Use `0·ln0 := 0`. m ≥ 2. A constant column gives E = 1 and d = 0, so that criterion gets weight 0 (shown as an explained result). If Σd = 0, weights are undefined: raise an error and suggest direct weights.
- Linear `min/a` needs a > 0. Vector normalization needs a column norm > 0. Min–max with max = min gives a constant column; it is defined as 0 (or flagged) [A].
- Negative raw payoffs: allowed only where the formula admits them (vector norm, TOPSIS). Entropy and linear normalization reject them with an explanation.
- Pairwise matrices: entries come from {1/9…9}, the diagonal is 1 and `a_ji = 1/a_ij` is enforced by the editor. Warn if IR > 0.10 (T: the decision maker should revise). n ≤ 2 needs no consistency check (T Q17).
- Ties: shared rank (1, 2, 2, 4), highlighted. ELECTRE ties go to the concordance set, per the note on T p.36.
- Weights must be non-negative and are renormalised to Σ = 1, with a visible note if the input did not sum to 1.

---

## C. Feature specification

### C.1 MVP (release 1)
1. Problem editor: alternatives and criteria (add, remove, rename, reorder); for each criterion, its type (quantitative or qualitative), direction (+/−) and unit; matrix grid with keyboard navigation and paste from Excel.
2. Qualitative conversion using T's bipolar scale, with an editable label→value map and a visible conversion table.
3. Normalization: vector, linear, min–max.
4. Weights: direct input, Entropy (with optional λ), AHP pairwise weights with the consistency check.
5. Ranking: SAW, TOPSIS, ELECTRE, AHP (one level of criteria → alternatives).
6. **Step-by-step trace for every method.** Each step shows the formula (KaTeX), the substitution with real numbers, intermediate tables, highlighted max/min/ideal cells, the decision rule and a generated explanation.
7. Side-by-side comparison of the methods' rankings.
8. Full Persian (RTL) and English (LTR) UI, with a language switch on every screen.
9. Textbook examples 1-1 … 1-8 as one-click sample problems, labelled with their page numbers.
10. Live recalculation and inline validation messages in both languages.
11. Rounding control: display precision, plus "textbook mode" (Q6).

### C.2 Release 2 (important)
- Hierarchical AHP with sub-criteria, and mixed pairwise/quantitative criteria (Ex 1-9).
- Group AHP and revised AHP.
- Rank aggregation: mean rank, Borda, Copeland, Poset (Hasse diagram).
- Sensitivity: weight sliders with live re-ranking, and a "what changes the winner" indicator.
- Save/load (JSON file + localStorage); shareable URL.
- Print/PDF view of the full solution, for homework submission.
- Glossary tooltips (from T §1-12) and the 25 test questions as a self-check quiz.

### C.3 Optional
- ANP supermatrix (Ex 1-12/1-13, problem 36).
- LINMAP / least squares (only once a source is provided).
- "Practice mode": the student enters intermediate values and the app checks each step.
- Practice problems 26–37 as guided exercises.
- Dark mode, PWA/offline install.

---

## D. User workflow

1. **Start**: choose *New problem*, *Textbook example* (list with § and page) or *Open file*.
2. **Define the problem**: name the alternatives and criteria; set each criterion's type, direction and unit. Tooltips explain *positive/negative* and *qualitative/quantitative*.
3. **Enter data**: matrix grid. Qualitative cells use a dropdown (VL…VH). Validation runs as the user types, e.g. "entropy requires non-negative values in C4".
4. **Choose the pipeline**, following the roadmap's steps 2→3→4→5 as a visible stepper: conversion (automatic if any criterion is qualitative), then normalization (the textbook default for the selected method is preselected and explained), then the weighting method (if AHP is chosen, a pairwise-comparison editor opens with a live IR badge), then one or more ranking methods.
5. **Review the solution**: numbered step cards (Step 1 … Step k). Each card has the formula, the substitution, a result table and a "Why?" panel that expands. A collapsed summary is always visible at the top.
6. **Result**: ranking table, chart, chosen alternative and a plain-language conclusion generated from the numbers (e.g. "A2 is selected because its weighted sum 0.740 is the highest").
7. **Compare and explore**: method comparison table, aggregation (release 2), weight sensitivity.
8. **Iterate**: edit any input and every step recomputes; changed values are briefly highlighted.
9. **Export**: print/PDF or JSON.

---

## E. Technical architecture

### E.1 Recommendation
| Concern | Choice | Reasoning |
|---|---|---|
| App type | **Static client-side SPA, no backend** | All computations are small matrices (≤ ~20×20) and run instantly in the browser. Without a server there is no hosting cost, it works offline and in class, and there are no accounts or privacy issues. A backend adds nothing for v1. |
| Language | **TypeScript (strict)** | The engine's correctness depends on precise data shapes (matrix dims, directions, traces). Types catch a large class of errors at compile time. |
| UI framework | **React + Vite** | Mature ecosystem for the two hard UI parts (editable grids and RTL support), very fast dev loop, simple static build. Svelte or Vue would also work; React has the best accessible-component and i18n support. |
| Styling | Tailwind CSS using **logical properties** (`ms-`, `me-`, `ps-`, `start`, `end`) | RTL/LTR mirroring then works without duplicating styles. |
| Components | Radix UI primitives (accessible dialogs, tooltips, tabs) | Accessibility out of the box, unstyled so the look stays academic. |
| Math rendering | **KaTeX** | Fast and synchronous, with good typography. Formulas are always rendered in an LTR island (`dir="ltr"`) inside Persian text, so notation stays conventional. MathJax is heavier and slower for live updates. |
| Calculation engine | **Plain TS module, no UI dependencies, no math library** | The operations needed (sums, norms, products, ln, sqrt, power iteration, matrix power) are about 200 lines. Owning them keeps every step traceable; a library such as mathjs would hide the intermediate values we need to display. |
| Numbers | IEEE double, full precision internally; rounding only at display or in "textbook mode" | Deterministic and reproducible |
| Validation | **Zod** schemas for the problem and for each method's inputs | One schema gives both runtime validation and TS types; error codes map to i18n messages. |
| State | Zustand store (problem + pipeline config); engine output derived with memoised selectors | Minimal boilerplate, and the derived state cannot drift from the inputs. |
| i18n | **i18next + react-i18next**, ICU messages, `Intl.NumberFormat('fa-IR')` for Persian digits | Mature pluralisation and interpolation, so step explanations can be templated with real numbers. |
| Fonts | Vazirmatn (fa), Inter (en), KaTeX fonts (math) | Open-licence fonts with good legibility at table sizes |
| Charts | Lightweight SVG components (bar chart of scores, ELECTRE dominance graph, Hasse diagram) | No heavy chart library needed |
| Testing | **Vitest** (engine unit + golden tests from the textbook), **fast-check** (property tests: Σw = 1, CL ∈ [0,1], invariance to row order), **Playwright** (e2e in fa and en, RTL screenshot checks) | The engine is pure, so most of the testing is cheap and exhaustive. |
| Deploy | GitHub Pages / Netlify / any static host; optional PWA | Zero maintenance |

### E.2 Calculation-engine design (the core idea)
Every method is a **pure function** that returns both the numbers and a structured **trace**:

```ts
type Step = {
  id: string;                    // 'topsis.idealPositive'
  titleKey: string;              // i18n key, never literal text
  formula?: string;              // LaTeX template, e.g. 'V^+_j = \\max_i v_{ij}'
  substitutions?: Substitution[];// LaTeX built from the actual numbers
  tables?: MatrixView[];         // values + highlight annotations (max, min, chosen, tie)
  explanation: { key: string; params: Record<string, number|string> }; // i18n with live values
  notes?: NoteKey[];             // e.g. textbook erratum, edge-case handling
};
type MethodResult<T> = { value: T; steps: Step[]; warnings: Issue[] };
```

- The UI renders only what the trace contains. Explanations are i18n templates filled with the trace's own numbers, so **text and numbers cannot diverge** (your §3.3 requirement).
- Methods compose: `topsis()` calls `vectorNormalize()` and embeds its steps, and each pipeline stage is reusable.
- A method registry (`id`, inputs schema, default normalization, `run`) lets a new method be added in one folder, with no UI changes beyond translations.
- Determinism: no randomness or dates, and a stable tie order (by alternative index).

### E.3 Localization strategy
- `dir` and `lang` are set on `<html>`; the layout mirrors through logical CSS properties.
- Math, matrices and subscripts stay LTR and keep Latin variable names (`a_ij`, `w_j`) in both languages, which is standard practice in Persian textbooks, including T.
- Digits: Persian digits in prose and tables in fa mode, Latin digits inside formulas [A, Q8]. Persian decimal separator "٫".
- Terminology uses T's glossary (§1-12) as the canonical fa↔en dictionary, kept in one `glossary.json` with tooltip definitions.
- Translation files are split by area (`ui`, `validation`, `methods/<id>`, `glossary`), and CI fails if a key is missing.

### E.4 Testing approach
1. **Golden tests** from T: Examples 1-2, 1-3, 1-4, 1-5, 1-6, 1-7, 1-8, 1-11 and 1-14…1-16, checked at full precision (tolerance 5e-4 against printed values) and in textbook rounding mode (exact match where T is self-consistent). Errata E2 and E5 are documented in the fixtures.
2. Hand-computed edge-case tests: zero, constant and negative columns, ties, m=2, n=1, IR boundary cases.
3. Property tests (fast-check).
4. Trace-consistency tests: every number appearing in a step's explanation equals the computed value.
5. e2e: load a sample, switch the language, edit a cell, check that the result updates; RTL visual snapshots.

---

## F. Implementation roadmap

| Phase | Objectives & deliverables | Depends on | Acceptance criteria | Main risks |
|---|---|---|---|---|
| **0 Decisions & fixtures** | Answer Q1–Q11; transcribe all textbook examples into JSON fixtures; freeze the fa/en glossary | — | You sign off the fixtures and the interpretations | Misreading scanned numbers (mitigated: I recomputed them) |
| **1 Engine core** | types, matrix utils, trace model, Zod schemas; qualitative conversion; 3 normalizations; entropy (+λ); AHP weights + consistency | 0 | Golden tests 1-2/1-3/1-4/1-8 (weights) pass; 100% branch coverage on the engine | Rounding policy |
| **2 Ranking engine** | SAW, TOPSIS, ELECTRE, single-level AHP; comparison of results | 1 | Golden tests 1-5/1-6/1-7/1-8 pass; edge-case suite passes | ELECTRE final-rule interpretation (E5) |
| **3 App shell & i18n** | Vite/React app, routing, fa/en with RTL/LTR, fonts, KaTeX, design tokens | 0 | Switching language mirrors the whole layout; no missing keys; Lighthouse a11y ≥ 95 | Bidirectional text in mixed formula sentences |
| **4 Problem editor** | criteria/alternatives editor, matrix grid, qualitative dropdowns, pairwise editor with reciprocal enforcement, validation messages, samples | 1, 3 | Each textbook example can be re-entered by hand and loaded as a sample; keyboard-only data entry works | Grid UX on mobile |
| **5 Step viewer & results** | step cards, highlights, "Why?" panels, ranking/summary, method comparison, rounding control | 2, 4 | For every MVP method, the screen shows each step from your brief (§3.3, items 1–8); a lecturer review checks examples 1-5…1-8 against the book | Information overload; needs your review |
| **6 MVP hardening & release** | e2e tests, responsive pass, print view, deploy | 5 | All tests green; works on phone, tablet and projector; deployed URL | — |
| **7 Release 2** | hierarchical/group/revised AHP, aggregation + Poset, sensitivity, save/share, glossary and quiz | 6 | Golden tests 1-9…1-11, 1-14…1-16 pass | Ex 1-9 sub-table weights may use a different approximation (to be checked) |
| **8 Optional** | ANP, LINMAP/LS (if sourced), practice mode | 7 | Ex 1-13 and problem 36 reproduce | ANP periodicity handling |

You validate after each phase before the next one starts, as your brief asks.

---

## G. Initial project structure

```
madm-stepwise/
├─ PLAN.md
├─ src/
│  ├─ engine/                    # pure TS, no React import allowed (lint rule)
│  │  ├─ core/                   # matrix.ts, trace.ts, rounding.ts, issues.ts, types.ts
│  │  ├─ schema/                 # zod schemas: problem, pairwise, weights
│  │  ├─ preprocess/             # qualitative.ts, normalize/{vector,linear,minmax}.ts
│  │  ├─ weights/                # entropy.ts, ahpWeights.ts, consistency.ts, direct.ts
│  │  ├─ rank/                   # saw.ts, topsis.ts, electre.ts, ahp.ts
│  │  ├─ ahp/                    # hierarchy.ts, group.ts, revised.ts      (R2)
│  │  ├─ aggregate/              # meanRank.ts, borda.ts, copeland.ts, poset.ts (R2)
│  │  ├─ anp/                    # supermatrix.ts                          (opt.)
│  │  ├─ registry.ts             # method metadata + run()
│  │  └─ __tests__/ + fixtures/textbook/*.json
│  ├─ i18n/{fa,en}/              # ui.json, validation.json, glossary.json, methods/*.json
│  ├─ ui/
│  │  ├─ components/             # MatrixGrid, PairwiseEditor, Formula, StepCard, MatrixView, RankChart, LangSwitch
│  │  ├─ features/               # problem/, pipeline/, solution/, compare/, samples/
│  │  └─ theme/                  # tokens, fonts, RTL helpers
│  ├─ state/                     # zustand store, selectors (engine calls)
│  └─ samples/                   # textbook examples as loadable problems
├─ e2e/                          # Playwright
└─ public/fonts/
```

Responsibilities: `engine` holds all academic logic and is the only place that computes. `i18n` holds all wording. `ui` only renders traces and edits the problem. `state` connects them. A lint rule forbids `engine` from importing `ui` or `i18n`.

---

## H. Open questions and assumptions

| # | Question | Options | My recommendation |
|---|---|---|---|
| Q1 | Scope: only the roadmap's methods, or the whole of Chapter 1 (adds hierarchical, group and revised AHP, ANP, Borda/Copeland/mean-rank, Poset)? | roadmap only / whole chapter | Whole chapter, phased (MVP = roadmap) |
| Q2 | Your brief mentions *states of nature, probabilities, payoff matrices* (decision under risk/uncertainty). These are **not** in the supplied materials. | exclude / you send the source chapter | Exclude until a source is provided |
| Q3 | LINMAP and least-squares weights are in the roadmap but only *named* in the textbook. | send the course notes for them / implement from Hwang & Yoon (1981, cited in T) with a "non-textbook source" label / drop | Send notes; otherwise Hwang & Yoon, clearly labelled |
| Q4 | AHP "eigenvector": the textbook's approximate method (column-normalise + row average) or the exact principal eigenvector? | approximate / exact / both | Approximate as default (it matches the book), exact shown as a comparison |
| Q5 | Linear normalization of negative criteria: always `min/a`, or `1 − a/max` when every criterion is negative (the book's literal rule)? | follow book literally / always min/a / user choice | Follow the book literally, with a user override |
| Q6 | Rounding: full precision, or reproduce the book's 3-decimal intermediate rounding? | full / textbook mode / both with a toggle | Both; full precision by default, plus a "textbook mode" toggle |
| Q7 | ELECTRE final choice: use the worked example's "row outranks column" reading (E5)? Also show the kernel/partial order when F is not a total order? | yes / other source | Yes to both |
| Q8 | Persian digits: Persian digits in tables and prose, Latin inside formulas? | as proposed / Latin everywhere | As proposed |
| Q9 | Must each method use the textbook's normalization (SAW → linear, TOPSIS/ELECTRE → vector), or may students mix freely? | locked / free with warning | Textbook default, changeable with a visible "non-standard" note |
| Q10 | Roadmap page 2 ("Linear Normalization with NPS", 0–10 scale): is this the qualitative conversion scale (T's 11-point bipolar scale), or a separate NPS-based normalization the lecturer teaches? | same as T's scale / different (please explain) | Treat as T's bipolar scale |
| Q11 | Deployment and audience: public URL or a university server? Any branding (university name or logo)? Accounts needed? | — | Static public site, no accounts |

**Assumptions already made (tell me if any is wrong):** the browser computes everything (no backend); the textbook is authoritative over the roadmap where they differ in detail; the matrix size limit is about 20×20 (classroom scale); the app is for teaching, so speed of input matters less than transparency.
