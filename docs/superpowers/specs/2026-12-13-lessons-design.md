# Lessons (درس‌نامه) — design

## Intent
Exam preparation for Momeni, «مباحث نوین تحقیق در عملیات», chapters 1 (MADM) and 2 (MODM), inside the app.
A student should be able to revise every topic section by section without the book: the idea, the formulas
(each with what its symbols mean and how/when to use it), a small worked example and the usual exam traps.

## Goals
- A third study view, `#lessons`, beside the glossary and the quiz (same `StudyPage`, same chapter filter).
- One lesson per book topic, in book order (see list below).
- Each lesson: idea · formulas (KaTeX, with "symbols" and "how to use" under each) · worked mini example
  (numbers small enough to do by hand) · exam traps · links (glossary terms, the lesson's quiz questions,
  "open in the app" to the related editor tab).
- A printable formula sheet (`#formulas`): every lesson's formulas on one page, no prose.
- A method comparison table (inside the formula sheet).
- "Read" marks per lesson, saved in localStorage, with progress in the lesson list.
- Persian and English, like the rest of the app.

## Non-goals
- No new solver features; no new samples.
- No copying of book text; explanations are written for the app (as the glossary and quiz are).

## Anti-goals
- Formulas or notation that disagree with the step-by-step solution cards. Lesson formulas use the same
  LaTeX notation as the engine (n_ij, w_j, E_j, d_j, CL_i^*, I_kl, NI_kl, IR = II/IRI, …).
- A worked example whose numbers are wrong: every example number is checked against the engine in tests.

## Lessons
Chapter 1: concepts (MADM/MODM, matrix, positive/negative criteria) · qualitative → quantitative (bipolar
scale) · normalization (vector, linear, min–max) · entropy · AHP weights and consistency · least squares ·
LINMAP · SAW · TOPSIS · ELECTRE · AHP ranking (hierarchy, revised AHP) · ANP · group AHP · combining
methods (mean rank, Borda, Copeland) and sensitivity.
Chapter 2: concepts (objectives, efficient/Pareto solution, ideal, payoff table) · simplex/Big-M/branch and
bound toolkit · ε-constraint · weighting · lexicographic · global criterion (p = 1, 2) · goal programming.

## Approaches
1. **Typed content file + one renderer (chosen).** `src/study/lessons.ts` holds structured data
   (`Lesson { id, chapter, titleFa/En, ideaFa/En, formulas: { latex, symbolsFa/En, useFa/En }[], example, traps,
   terms, quiz ids, tab }`); `LessonsView` renders it. Same pattern as glossary/quiz, testable (every LaTeX
   compiles, every term/quiz id exists, example numbers match the engine).
2. Markdown files per lesson rendered at runtime — needs a markdown + math pipeline the app doesn't have.
3. Generate lessons from the engine's steps — exact, but cannot explain ideas or traps.

## Builder's calls
- Lessons are lazy-loaded with the study page (already lazy).
- Hash routes `#lessons`, `#lessons/<id>`, `#formulas`; `studyFromHash` extended.
- Print: the formula sheet uses the existing print styles; the lesson list and buttons are `print:hidden`.
