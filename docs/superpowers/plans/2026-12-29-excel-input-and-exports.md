# Excel Input and Exports Implementation Plan

> Executed natively in one session (the user asked for plan and build together). Steps are checked off as they pass.

**Goal:** Read a problem from an Excel template and export MADM/MODM results as polished Excel, Word and PDF files.

**Architecture:** `ReportDoc` (pure data) is built from the problem and the run; `DocView` (screen + print), `docx.ts` and `workbook.ts` draw it. OOXML is written and read directly over `fflate`.

**Tech Stack:** React 19, TypeScript, KaTeX, fflate (new), Vazirmatn TTF (OFL, new asset).

**Spec:** `docs/superpowers/specs/2026-12-29-excel-input-and-exports-design.md`

## Global Constraints

- No other new dependency. Export code loads lazily (not in the first bundle) and is precached for offline use.
- fa and en have identical keys. Persian output: RTL, Persian digits, "٫".
- The engine and saved problem format do not change.
- Tests run locally only; nothing is committed or pushed without the user asking.

## Review Focus

1. A name with `&`, `<`, a quote or a control character → the files still open. (Task 2)
2. Excel turned "1/3" into a date → an error naming the cell, not a wrong number. (Task 4)
3. Persian/Arabic digits, "٫", formulas and percent cells in the filled file → read as the shown value. (Task 4)
4. Inserted blank rows/columns or renamed sheet → still found by its labels. (Task 4)
5. A problem that has errors or no result → Export is not offered. (Task 6)

### Task 1: Report document — `src/export/doc.ts`, `steps.ts`, `madm.ts`, `modm.ts`, `svg.ts`
Produces: `madmReport(problem, run, ctx: Ctx, o: {detail, title?, author?, robust?}): ReportDoc`, `modmReport(problem, run, ctx, o): ReportDoc`, `Ctx = {t, lang, shown, rounded}`.
- [ ] Test: for every sample, both languages, summary and full build without `undefined`/raw keys; company sample ranks equal the golden ranks; every step table has rows as wide as its head.
- [ ] Move `modmParams`, `fixStep`, `withProblemNotes` out of the view into `src/ui/modm/params.ts`.
- [ ] Implement.

### Task 2: OOXML basics — `src/export/ooxml/{xml,omml,xlsx}.ts`
Produces: `esc`, `zipFiles`, `segments(text, rtl)`, `omml(latex, lang): string`, `writeXlsx(book: Book): Uint8Array`.
- [ ] Test: every distinct formula of the samples converts, is well-formed, keeps all its letters and digits; special characters survive.
- [ ] Implement.

### Task 3: Word — `src/export/docx.ts`
Produces: `reportDocx(doc, assets: {fonts, png}): Uint8Array`.
- [ ] Test: well-formed parts; relationships resolve; bidi paragraphs; landscape section for wide tables; embedded font de-obfuscates to the original.
- [ ] Implement. Validate against the OOXML schemas.

### Task 4: Template and reader — `src/export/{template,importSheet}.ts`, `ooxml/readXlsx.ts`
Produces: `templateBook(side, ctx): Book`, `dataSheet(problem, ctx): Sheet`, `modelSheet(...)`, `readProblem(bytes, current): {ok, problem} | {ok:false, errors:{cell, code, params}[]}`.
- [ ] Test: every MADM/MODM sample → sheet → read back gives the same matrix/model; the five bad-input cases; both languages.
- [ ] Implement.

### Task 5: Excel report — `src/export/workbook.ts`
- [ ] Test: sheet names valid and unique; numbers stored as numbers; the report reopens as the same problem.
- [ ] Implement. Validate against the OOXML schemas.

### Task 6: Interface — `src/ui/io/{ExportDialog,ExcelMenu,DocView,print}.tsx`, both editor pages, both reports
- [ ] Test: menu, dialog, error list, export hidden without a result, no accessibility violations.
- [ ] Implement; replace the two hand-written report pages with `DocView`.

### Task 7: Check the real thing
- [ ] Full tests (3 parallel shards), typecheck, build, bundle size.
- [ ] Open template, Excel and Word files in Excel/Word and look at every page; print PDFs from Chrome and look at them; both languages, both sides.
- [ ] README.
