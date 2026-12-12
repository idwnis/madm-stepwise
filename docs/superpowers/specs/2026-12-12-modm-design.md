# MODM (Chapter 2) — design

Status: draft for approval, 2026-12-12.
Source: Momeni, *مباحث نوین تحقیق در عملیات*, Chapter 2 "تصمیم‌گیری چندهدفه (MODM)", book pp. 91–145
(scans `MODM_Momeni/91.jpg … 145.jpg`). Page numbers below are printed book pages.

## 1. Intent

The app today covers Chapter 1 (MADM) of the course textbook, step by step, and is checked against every worked
example. The user wants Chapter 2 (MODM) added in the same spirit, so students can solve, check and study the next
part of the course in the same app. The roadmap once marked MODM "outside this section"; that exclusion is now lifted.

Success: every worked example of Chapter 2 opens with one click, solves with the book's method, shows **full simplex
tableaux** at every step, and reproduces the book's numbers (or flags the book's typo and shows the corrected value).

## 2. Goals, non-goals, anti-goals

**Goals**
- Model editor for linear multi-objective models: decision variables (optionally integer), objectives (Max/Min),
  system constraints, goal constraints.
- The book's five methods (§2-5…§2-9): ε-constraint (objective → constraint), weighting (with coefficient
  normalisation), absolute priority (lexicographic), global criterion (p = 1 and p = 2), goal programming.
- Goal programming: deviations d⁺/d⁻, unwanted deviation per goal type (≥ → d⁻, ≤ → d⁺, = → both), ordinal priorities
  P₁…Pₖ, cardinal weights, and the combination (weights inside a priority level).
- Full simplex tableaux for every LP solved, with entering/leaving variable, pivot element and the ratio test shown.
- GP solved two ways from one engine (user's decision):
  - **A (default): multi-priority simplex** (Lee's modified simplex, book cites Lee on p.126): one Cⱼ−Zⱼ row per
    priority level; entering column chosen by the highest priority row that can still improve and is not blocked by a
    higher row's positive entry.
  - **B: sequential** — solve P₁, fix its achievement as a constraint, solve P₂, … (as the book does in §2-7, Ex 2-4).
  - The solution view says whether A and B agree (they must for the deviations; x may differ on ties — say so).
- Two-variable problems: graph of the feasible region with corner points table (Ex 2-1, Fig 2-1) and the graphical GP
  method (§2-15, Ex 2-12/2-13, Fig 2-2/2-3): goal lines with d⁺/d⁻ arrows, the region shrinking priority by priority.
- Integer variables: branch-and-bound tree; each node shows its LP result and expands to its tableaux.
- Global criterion p = 2: quadratic objective — solved outside the simplex (see §5), clearly labelled.
- Solution concepts (§2-3): for 2-variable models, classify corner points as optimal / non-dominated / dominated
  (Ex 2-1 table), and let the user mark a preferred or satisfying point.
- Textbook samples Ex 2-1 … 2-13, each with a fixture test.
- Study: the 15 key terms of §2-17 added to the glossary (with a MADM/MODM chapter tag), about 17 quiz questions on
  the topics of §2-18, written for the app with explanations (as the MADM quiz was), added to the quiz, MODM topics in the method advisor if it fits naturally.
- Bilingual fa/en, RTL, dark mode, mobile, offline, print report, save/open/share link — same as MADM.

**Non-goals**
- Nonlinear objectives or constraints in general (book says it restricts itself to linear models, p.92). The one
  exception is the p = 2 global-criterion objective, which the app builds itself.
- Turning word problems into models automatically. The editor's structure teaches the modelling instead.
- Interactive MODM methods not in the chapter (STEM, Zionts–Wallenius, fuzzy goal programming).

**Anti-goals** (would make this a failure even if it works)
- Tableaux whose numbers disagree with the final answer or with the book's worked results.
- Breaking or cluttering the existing MADM workflow, URLs, saved files or share links.
- Silently "fixing" the book: every deviation from the printed text is labelled in the step output.

## 3. Constraints

- Same stack and structure as today: React 19, TypeScript, Vite, Tailwind 4, KaTeX, Vitest; static GitHub Pages site,
  offline service worker; no server, no accounts.
- Engine is pure TypeScript under `src/engine/`, UI-free and fully unit-tested, like the MADM engine.
- Rounding option (precise / rounded to k decimals) applies to MODM steps too; tableaux use exact arithmetic
  internally and round only for display, so rounding never changes a pivot choice.
- Classroom size: tens of variables and constraints. Exact rational arithmetic (fractions) is preferred for the
  tableaux so students see 4/7, not 0.5714 (book writes fractions, e.g. p.100). Fall back to floats if a denominator
  grows past a safe bound, and say so.
- Persian digits in prose and tables, Latin in formulas (existing rule Q8).

## 4. Approaches considered

| | Approach | Trade-off | Decision |
|---|---|---|---|
| Tableau detail | A. Book level (each sub-LP formulation + its answer) + graph | Cheapest, matches book text | Rejected by user |
| | **B. Full simplex tableaux at every step** | Most work; what exams ask | **Chosen** |
| GP solving | A. Multi-priority (Lee) single tableau | Classic GP tableau, needs its own engine | **Default** |
| | B. Sequential LP per priority | Simple, matches §2-7 narrative | **Also offered** ("Both, A default") |
| Artificial variables | **Big-M** (default) / two-phase (switch) | Big-M is what most Iranian OR courses teach | My call; user may override |
| Where MODM lives | **Same app, MADM/MODM switch in header** | Reuses shell, settings, study, offline | My call |
| | Separate app | Duplicates everything | Rejected |
| p = 2 solve | Wolfe's method in tableaux | Heavy, rarely taught here | Rejected |
| | **Active-set QP solve, shown as steps, labelled "not simplex"** | Honest, small | My call |

## 5. Design

### 5.1 Engine (`src/engine/modm/`)
- `rational.ts` — fraction type (bigint numerator/denominator) with display to fraction or decimal.
- `tableau.ts` — simplex that records every iteration: tableau, Cⱼ, Zⱼ, Cⱼ−Zⱼ (one row, or one per priority),
  basis, entering (most negative/positive per Max/Min convention), ratio column, leaving, pivot. Big-M (M kept
  symbolic as `a + bM`) or two-phase. Statuses: optimal, infeasible, unbounded, alternative optima (zero Cⱼ−Zⱼ on a
  non-basic column — reported, as the book's Ex 2-1 discusses non-unique points). Bland's rule as tie-break.
  Existing `core/lp.ts` stays for LINMAP; it may later delegate to this engine.
- `methods/epsConstraint.ts`, `weighting.ts` (normalise each objective's coefficients by their sum when units differ,
  Min → Max(−f)), `lexicographic.ts`, `globalCriterion.ts` (p = 1 → LP; p = 2 → convex QP by active set on the
  same constraints, iterations shown as KKT steps), `goal.ts` (model → deviation variables, unwanted set, objective
  with priorities/weights; solve by A multi-priority tableau or B sequential).
- `branchAndBound.ts` — depth-first B&B over the tableau engine; tree of nodes with bounds, branching variable, prune
  reason.
- `geometry2d.ts` — for 2-variable models: half-planes, feasible polygon, corner points, objective values, dominance
  classification; for GP, the per-priority feasible region sequence.
- Each method returns the same step/outcome shape the MADM solution view already renders (`core/outcome.ts`
  extended with a `tableau` and `bbTree` step kind).

### 5.2 Problem model (`src/problem/modm/`)
- `ModmProblem`: variables (name, integer flag), objectives (name, sense, coefficients, unit), system constraints
  (coefficients, ≤/≥/=, rhs), goals (name, expression coefficients or "objective k", target, type ≥/≤/=, priority level,
  weight on d⁻ and d⁺), method choice and method options (ε bounds, objective weights, priority order, p, GP solve
  mode A/B, Big-M/two-phase).
- Validation with issue list (same component as MADM), autosave, undo/redo, JSON save/open and share links with a
  `kind: "modm"` field; existing MADM files without `kind` keep opening as MADM.

### 5.3 UI
- Header switch **MADM | MODM** (fa: چندشاخصه | چندهدفه); route/state keeps each side's problem separately.
- MODM editor: variables row; objectives table; system constraints table; goals table (target, sign, unwanted
  deviation auto-filled from sign and editable, priority, weight); method panel; samples menu "مثال‌های فصل دوم".
- Solution view: numbered step cards as in MADM — model in KaTeX, then each LP/stage with collapsible tableaux
  (pivot cell highlighted, entering column and leaving row marked, ratio column), final answer card with objective
  values and deviations in plain language ("the 4th goal falls 5.5 tons short", Ex 2-12 p.129); 2-variable graph
  card; B&B tree card; GP A-vs-B agreement card.
- Print report and mobile layout follow the existing patterns.

### 5.4 Textbook samples and expected results (fixtures)
| Ex | Page | Method | Book result |
|---|---|---|---|
| 2-1 (a), (b) | 93–95 | concepts, graph | (b) optimum B(0,3); (a) no optimum, A,B non-dominated, E(1,3) preferred, F(3,2) satisfying |
| 2-2 | 96–97 | ε-constraint (f₁ ≥ 18) | x = (7, 2), f₂ = 80 |
| 2-3 | 98–100 | weighting 0.75/0.25, f₁ ÷ 7000 | x = (50, 350), Z = 146.3 |
| 2-4 | 101–103 | absolute priority (f₂ then f₁) | x = (700, 300), f₂ = 5100, f₁ = 2800 |
| 2-5 | 104–105 | global criterion p = 1, p = 2 | p=1: (250, 0); p=2: (230.7, 38.6) — verified numerically |
| 2-6, 2-7 | 110–111 | deviation arithmetic | d⁺₁=1, d⁺₂=50; d⁻=2, 40, 3 |
| 2-8 | 114–115 | goal constraint | modelling only |
| 2-9 | 118–120 | integer GP (advertising) | model in book; app solves it |
| 2-10 | 120–123 | integer GP (sports facilities) | model in book; app solves it |
| 2-11 | 123–126 | GP (investment, 10 vars) | model in book; app solves it |
| 2-12 | 126–130 | graphical GP | A(2.5, 10.5), d⁻₄ = 5.5, d⁺₁ = 390 — verified |
| 2-13 | 130–131 | add P₅ | solution unchanged, d⁻₅ = 8 |

For 2-9…2-11 the book gives no solved values. Checked independently (brute force / HiGHS, 2026-12-12):
- 2-9: every goal met (all unwanted deviations 0); alternative optima x ∈ {(9,5) … (10,6)}.
- 2-10: unique x = (1, 0, 7, 12); P1–P4 met, P5 weighted shortfall 93.
- 2-11: P1–P6 and P8 met; goal 7 (return ≥ 20,000 on 5,000 invested) is unreachable — best return 960,
  shortfall 19,040. Shown with a note (likely a book typo).

### 5.5 Book errata (shown as labelled notes)
- Ex 2-5 says "Example 2-3 again" but uses 2x₁ + x₂ ≤ 500 instead of 3x₁ + x₂ ≤ 500; the sample follows Ex 2-5's
  printed model (its answers match it) and notes the difference.
- Ex 2-8: 0.2x_B in the LP form becomes 0.3x_B in the goal form (p.114); use 0.2.
- Ex 2-12 p.130: "x₁ + d₂⁻ + d₂⁺ = 12" should be "− d₂⁺".
- Ex 2-5 p=2: book's f₁ = 1,039,000 is the exact optimum ≈ 1,038,660 (x₁ ≈ 230.67, x₂ ≈ 38.66) after the book
  rounds x₁ to 230.7.
- Ex 2-10: the book solves with the P₄ goal written with d₃⁺ inside (p.122, second form). Goals have no
  deviation-on-deviation terms here, so the app uses the equivalent first form 3x₁ + 10x₂ + 2x₃ + 2x₄ ≤ 55
  (same achievement vector) and says so in a note.

## 6. Phases
1. Tableau engine (rational, Big-M + two-phase, iteration log) + tests on textbook LPs.
2. MODM model, editor, header switch, save/share; ε-constraint, weighting, absolute priority, global p=1; samples
   2-2…2-5; tableau step cards.
3. Goal programming: model builder, mode A (multi-priority tableau) and mode B (sequential), agreement card;
   samples 2-6…2-8, 2-11–2-13.
4. 2-variable geometry: feasible region/corner-point card, dominance classification (Ex 2-1), graphical GP
   (Fig 2-3).
5. Integer: branch-and-bound tree; samples 2-9, 2-10. Global criterion p = 2 (QP steps).
6. Study (glossary, quiz), report, mobile pass, README/user-guide update, PLAN.md status.

## 7. Calls I made (check these)
- Big-M default with a two-phase switch.
- Exact fractions in tableaux.
- Same app with a header switch; MODM has its own samples menu and saved-file kind.
- p = 2 solved by an active-set QP shown as steps, not simplex.
- In mode A, ties between alternative optima are broken by Bland's rule, and A/B differences in x (not in
  achievement) are explained rather than treated as errors.
- Practice problems 18–32 are not added as samples in this round (most are "formulate the model"); 27–32 can be
  added later as samples since they are already in model form.

## 8. Left to the builder
Component breakdown, file names beyond the folders above, the exact tableau layout on mobile (horizontal scroll inside
the card is acceptable), and the QP algorithm details.
