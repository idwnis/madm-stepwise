# Score ranges for qualitative criteria

**Intent.** The app should not be tied to the book's 0–10 scale: a user can score a qualitative criterion on 1–11, 1–100 or a range of their own.

**Goals**
- Each qualitative criterion has its own range; criteria of one problem may use different ranges.
- Ready ranges: the book's scale (default, chosen in words), 1–5, 1–7, 1–10, 1–11, 1–100.
- Own ranges: smallest and largest value, remembered in the browser, removable, carried by the file and share link.
- On a range the score is typed as a number (decimals allowed); a score outside it is flagged.
- A negative criterion is reversed: r = min + max − x, and counts as positive afterwards.
- Changing one range to another keeps the numbers; switching between words and numbers clears the column (undoable).
- The solution, report and print show each criterion's range and the reversal.
- Old problems and links open unchanged and give the same answers.

**Non-goals.** Words on custom ranges; negative scores (min ≥ 0, since the ratio-based methods assume non-negative data).

**Approaches.** (1) A numeric range per criterion — picked: precise and simple. (2) The nine words mapped onto any range: loses the precision a 1–100 range is chosen for. (3) One range for the whole problem: cannot mix questionnaires.

## Plan
1. Engine and model: `criteria[].range?: {min, max}` (absent = book scale); `quantify` validates and reverses; `runProblem` reports `editor.cell.outOfRange`; `updateCriterion` clears only on words ↔ numbers; `pasteBlock` keeps numbers. Tests: `preprocess.test.ts`, `ranges.test.ts`.
2. Editor: range list, add/remove form, numeric cells with the range as placeholder. Tests: `app.test.tsx`.
3. Solution, report, print, README. Tests: i18n coverage, full suite, build, a look in the browser.

**Review focus:** Persian digits in the range form; min ≥ max; a range from a shared link that this browser does not know; browser storage blocked or corrupt; removing a range that is in use.
