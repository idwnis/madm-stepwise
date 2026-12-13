# MODM — rulings made during execution and deferred minors

Branch `modm`, plan `2026-12-12-modm.md`, spec `../specs/2026-12-12-modm-design.md`.
Each ruling was a decision taken without asking; "if wrong" says what it costs.

## Rulings

1. Ex 2-10 P4 goal is entered in the book's first form (≤ 55, d₄⁺ unwanted); the book solves with the second form (d₃⁺ inside). Same achievement vector; a note says so. If wrong: only the displayed goal row differs from the book.
2. `share.ts` narrows on `kind`; MADM editor never loads a MODM file. If wrong: small UI change.
3. No worktree; work on branch `modm`; the untracked `presentation/` folder is never committed.
4. Bland's rule switches on only after a basis repeats, and those tables are labelled. If wrong: a degenerate book tableau may differ.
5. Big-M "unbounded with a positive artificial" is settled by an unlogged phase 1 → infeasible. If wrong: that rare case shows no phase-1 log.
6. Erratum notes are attached by the samples layer, not detected by the engine.
7. Corners are named A, B, C… counter-clockwise from the vertex with the largest x₁ (reproduces Ex 2-1). If wrong: renaming only.
8. The Ex 2-5 p = 2 printed-value note lives with the samples (Task 12).
9. Integer variables + global criterion p = 2 → error `modm.bb.qpInteger`; lexicographic with integers runs branch-and-bound per stage.
10. QP computes internally and returns numbers; its steps are labelled "not simplex".
11. Ex 2-5 p = 2: exact optimum x ≈ (230.67, 38.66), f₁ ≈ 1,038,660; the book's 38.6 / 1,039,000 come from rounding x₁ first.
12. Nodes left unexplored when branch-and-bound stops stay unpruned leaves; the tree says the search stopped.
13. Integer models use integer ideals f* in the global criterion.
14. A saved problem's Big-M / two-phase choice wins over the app option; weights on wanted deviation sides are not required.
15. Task 10's solution tab used StepCard only; the rich views came in Task 11.
16. A MODM link or file opened on the MADM side switches sides and loads (and vice versa).
17. Browser checks (RTL, 375 px, light/dark) were done by the controller in the preview, not by subagents.
18. Task 11 tests built book problems from fixtures before the samples existed.
19. The Chapter 2 samples menu sits in the MODM toolbar (plan said the model panel).
20. Sample erratum notes are stored on the problem and shown on the result step and card; they are dropped on the first user edit (undo brings them back).
21. Branch-and-bound limits: depth 30, about 2M tableau cells of work, 250k cells kept for display, per call. If wrong: a legitimate deep search stops early, with a visible warning.
22. Solving stays on the main thread; first paint on `#modm/solution` is protected, but a slow solve can still freeze the page once it starts. A Web Worker would fix this.

## Deferred minors (none blocks merge; triaged by the final review)

Engine
- Two-phase drops a redundant row without a note; the infeasible-with-ray Big-M log ends on an unbounded-looking table (add a reason note).
- `alternativeOptima` may flag degenerate alternatives; the note is dropped for integer models.
- Root-infeasible integer models say "explored N nodes" rather than "LP infeasible".
- Rounded weighting can silently round a coefficient to 0; `modm.note.normalized` wording for an all-zero objective.
- No float fallback for huge denominators (spec §3); display already switches to decimals.
- Branch-and-bound accounting: priority-snapshot rows undercounted; budgets are per call, not per solve; the depth warning can fire when capped nodes would have been pruned; `nodeLimit` text says "best found shown" even with no incumbent.
- QP has no anti-cycling (throws are now caught and shown as an issue).
- Goal: non-optimal level mapped to infeasible; all-zero level gives a 0 ≤ 0 row; goal with no unwanted deviation doesn't shrink the plotted region.
- Geometry: vertex-only dominance; `exactCorner` tolerance is absolute; plot box ignores goal polygons; corner names past Z.
- `modelLatex` ignores weights; duplicated local `abs`; `parseQ` mantissa length uncapped.

UI
- Editor scaffolding and `useModmProblem` duplicate the MADM ones (shared `useUndoable` / `EditorShell` would stop drift); ref mutated during render; index keys on rows.
- Paint deferral uses `setTimeout(0)`; `requestAnimationFrame` + timeout would guarantee paint first.
- QP active-set table shows `x1` unsubscripted; `hasKey` checks only `en`.
- Latin digits in the fa objectives help text examples; `share.wrongSide` key now unused; `modm.note.ex2_8_coeff` unused (no Ex 2-8 sample).
- `settings.tsx` writes `lang` to localStorage unguarded (pre-existing).
- Study page: 50 ms scroll after the chapter filter widens may race.

Tests
- Weak or missing: Bland branch in the priority simplex; Ex 2-13 achievement pin; ratio "—" assertion is conditional; empty-level fallback onto a segment target; sequential-mode plot; `a = b = 0` lines; LaTeX for Ex 2-10/11/13 and integer models; mapping tests for `p` / `order` / `mode`; title test only in fa.
