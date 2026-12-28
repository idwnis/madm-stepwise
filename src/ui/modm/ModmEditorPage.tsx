import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, Download, FileDown, FilePlus2, FolderOpen, Goal, Link2, Redo2, Sigma, SquareFunction, Trophy, Undo2 } from 'lucide-react';
import { emptyModm, type ModmProblem } from '../../problem/modm/model';
import { runModm, type ModmRun } from '../../problem/modm/run';
import { encodeProblem, isModm, toJSON } from '../../problem/share';
import { toLocaleDigits } from '../../i18n';
import { useSettings } from '../settings';
import { Button, IconButton, cx } from '../components/ui';
import { Separator } from '@/components/tailgrids/separator';
import type { Incoming, OpenElsewhere } from '../side';
import { invalidCells, type ModmTab } from './cells';
import { useModmProblem, type ModmUpdate } from './useModmProblem';
import { ModelPanel } from './ModelPanel';
import { GoalsPanel } from './GoalsPanel';
import { MethodPanel } from './MethodPanel';
import { ModmSampleMenu } from './ModmSampleMenu';
import { ModmErrorBoundary } from './ModmErrorBoundary';
import { GuideBanner } from '../components/GuideBanner';
import { MODM_SAMPLES } from '../../samples/ch2';
import { ExcelMenu } from '../io/ExcelMenu';
import { useImport } from '../io/useImport';
import { saveAs } from '../io/save';

const ExportDialog = lazy(() => import('../io/ExportDialog').then((m) => ({ default: m.ExportDialog })));
const ModmSolutionView = lazy(() => import('./ModmSolutionView').then((m) => ({ default: m.ModmSolutionView })));

const SOLVING = <div className="h-64 rounded-2xl border border-stone-200 bg-surface" aria-busy="true" />;

const TABS: { id: ModmTab; icon: typeof Sigma }[] = [
  { id: 'model', icon: SquareFunction },
  { id: 'goals', icon: Goal },
  { id: 'method', icon: Sigma },
  { id: 'solution', icon: Trophy },
];
const tabFromHash = (): ModmTab | null => {
  const m = /^#modm\/(\w+)/.exec(location.hash);
  return TABS.find((x) => x.id === m?.[1])?.id ?? null;
};

/** The MODM editor: model, goals, method and solution tabs, laid out like the MADM `EditorPage`. */
export function ModmEditorPage({ active, incoming, onOpenElsewhere }: {
  active: boolean; incoming: Incoming<ModmProblem> | null; onOpenElsewhere: OpenElsewhere;
}) {
  const { t } = useTranslation();
  const { lang, opts, dir } = useSettings();
  const { problem, update, undo, redo, canUndo, canRedo } = useModmProblem();
  // A user edit drops the sample's book notes (errata): they describe the book's model, not an edited one.
  // Loading a sample, a file or a link uses `update` directly and keeps the notes it brings; undo restores them.
  const edit = useCallback<ModmUpdate>((f, coalesce) => update((p) => {
    const next = f(p);
    if (next === p || !next.notes) return next;
    const { notes: _dropped, ...rest } = next;
    return rest;
  }, coalesce), [update]);
  const [tab, setTabState] = useState<ModmTab>(() => tabFromHash() ?? 'model');
  const [toast, setToast] = useState<string | null>(null);
  const [samplesOpen, setSamplesOpen] = useState(false);
  const [exporting, setExporting] = useState<ModmRun | null>(null);
  // the guide opens on every load and with every new problem; closing it hides it until then (as on the MADM side)
  const [guide, setGuide] = useState(true);
  const fileInput = useRef<HTMLInputElement>(null);

  // A cold load straight onto the solution tab (a link or a reload of #modm/solution) paints the page
  // first and solves just after, so even a slow solve never blocks the first paint: the timer is set from
  // an animation frame, i.e. it fires after the frame has been painted.
  const [solveReady, setSolveReady] = useState(() => tab !== 'solution');
  useEffect(() => {
    if (solveReady) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const frame = requestAnimationFrame(() => { timer = setTimeout(() => setSolveReady(true), 0); });
    return () => { cancelAnimationFrame(frame); clearTimeout(timer); };
  }, [solveReady]);

  // solved only while the solution tab is open, and only again when the problem or the options change:
  // one lazy solve per (problem, options), so leaving the tab and coming back does not solve again
  const solve = useMemo(() => {
    let r: ModmRun | undefined;
    return () => (r ??= runModm(problem, opts));
  }, [problem, opts]);
  const run: ModmRun | null = tab === 'solution' && solveReady ? solve() : null;

  const setTab = (id: ModmTab) => {
    if (id !== tab) history.pushState(null, '', `#modm/${id}`);
    setTabState(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  useEffect(() => {
    const on = () => { const h = tabFromHash(); if (h) setTabState(h); };
    addEventListener('popstate', on);
    return () => removeEventListener('popstate', on);
  }, []);
  // On becoming the shown side: a link such as #modm/goals names the tab to open (adopt it, whatever order the
  // App's and this editor's popstate handlers ran in); the bare placeholder #modm gets this editor's current tab.
  useEffect(() => {
    if (!active) return;
    const named = tabFromHash();
    if (named) { if (named !== tab) setTabState(named); } else history.replaceState(null, '', `#modm/${tab}`);
  }, [active]);
  useEffect(() => {
    if (!active) return;
    const on = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, [active, undo, redo]);
  useEffect(() => {
    if (!incoming) return;
    update(() => incoming.problem);
    setToast(incoming.message);
  }, [incoming, update]);
  useEffect(() => { if (!toast) return; const id = setTimeout(() => setToast(null), 2500); return () => clearTimeout(id); }, [toast]);

  const issuesPerTab = invalidCells(problem);
  const idx = TABS.findIndex((x) => x.id === tab);
  const next = TABS[idx + 1];
  const Next = dir === 'rtl' ? ChevronLeft : ChevronRight;

  const saveFile = () => saveAs(toJSON(problem), 'modm-problem.json');
  const { openFile, errors } = useImport({ modm: problem }, (q, message) => {
    if (!isModm(q)) { onOpenElsewhere(q, message); return; }
    update(() => q);
    setGuide(false);
    setToast(message);
  }, setToast);
  // no solution to export: the solution tab says why
  const openExport = () => { const r = solve(); if (r.outcome?.ok) setExporting(r); else setTab('solution'); };
  const copyLink = async () => {
    const url = `${location.origin}${location.pathname}?p=${await encodeProblem(problem)}#modm/model`;
    try { await navigator.clipboard.writeText(url); setToast(t('share.copied')); } catch { prompt(t('share.link'), url); }
  };
  const newProblem = () => {
    if (!confirm(t('editor.confirmNew'))) return;
    update(() => emptyModm());
    setGuide(true);
    if (tab !== 'model') setTab('model');
    setToast(t('editor.created'));
  };

  const loadSample = (id: string) => {
    const s = MODM_SAMPLES.find((x) => x.id === id);
    if (!s) return;
    update(() => s.problem(lang));
    // the guide's job is done once an example is open: it would only push the example's data down
    setGuide(false);
    if (tab !== 'model') setTab('model');
    setToast(t('editor.loaded', { title: `${t(s.titleKey)} · ${t('preview.page', { page: toLocaleDigits(String(s.page), lang) })}` }));
  };

  return (
    <div className="pb-8">
      {/* on phones the editing toolbar steps aside on the solution tab, where it has nothing to act on */}
      <div className={cx('mx-auto max-w-6xl px-4 pt-3 print:hidden', tab === 'solution' && 'max-md:hidden')}>
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-stone-200 bg-surface p-1.5">
          <Button size="sm" variant="secondary" onClick={newProblem}><FilePlus2 size={16} />{t('editor.new')}</Button>
          <ModmSampleMenu open={samplesOpen} onOpenChange={setSamplesOpen} onPick={loadSample} />
          <ExcelMenu side="modm" onFile={openFile} onError={setToast} />
          <span className="flex-1" />
          <Button size="sm" variant="primary" disabled={Object.values(issuesPerTab).some((n) => n > 0)} onClick={openExport}><FileDown size={16} />{t('export.open')}</Button>
          <div className="flex items-center gap-0.5">
            <IconButton label={t('share.save')} onClick={saveFile}><Download size={18} /></IconButton>
            <IconButton label={t('share.open')} onClick={() => fileInput.current?.click()}><FolderOpen size={18} /></IconButton>
            <input ref={fileInput} type="file" accept="application/json,.json,.xlsx" className="hidden" tabIndex={-1} aria-hidden
              onChange={(e) => { openFile(e.target.files?.[0]); e.target.value = ''; }} />
            <IconButton label={t('share.link')} onClick={() => void copyLink()}><Link2 size={18} /></IconButton>
            <Separator orientation="vertical" className="mx-1 h-5" />
            <IconButton label={t('editor.undo')} disabled={!canUndo} onClick={undo}><Undo2 size={18} className="rtl:-scale-x-100" /></IconButton>
            <IconButton label={t('editor.redo')} disabled={!canRedo} onClick={redo}><Redo2 size={18} className="rtl:-scale-x-100" /></IconButton>
          </div>
        </div>
      </div>

      {/* desktop tabs */}
      <nav aria-label={t('nav.tabs')} className="sticky top-0 z-30 mt-1 hidden border-b border-stone-200 bg-canvas print:!hidden md:block">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5">
          <div className="flex items-center gap-1 rounded-2xl bg-stone-100 p-1 ring-1 ring-inset ring-stone-200/70">
            {TABS.map(({ id, icon: Icon }, k) => (
              <button key={id} type="button" onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}
                className={cx('relative flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-all duration-200 focus-visible:outline-2 focus-visible:outline-primary',
                  tab === id ? 'bg-surface-raised text-stone-900 ring-1 ring-stone-300' : 'text-stone-600 hover:text-stone-900')}>
                <span className={cx('grid h-6 w-6 place-items-center rounded-lg text-xs tabular-nums transition-colors', tab === id ? 'bg-primary text-primary-foreground' : 'bg-stone-200/70 text-stone-500')}>
                  {tab === id ? <Icon size={14} aria-hidden /> : toLocaleDigits(String(k + 1), lang)}
                </span>
                {t(`modm.tab.${id}`)}
                {issuesPerTab[id] > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[11px] text-white">{toLocaleDigits(String(issuesPerTab[id]), lang)}</span>}
              </button>
            ))}
          </div>
        </div>
      </nav>

      <main id={active ? 'main' : undefined} className="mx-auto max-w-6xl px-4 pt-4 md:pt-4">
        {tab === 'model' && guide && <GuideBanner prefix="modm.intro" steps={TABS.map(({ id, icon }) => ({ id, icon, label: t(`modm.tab.${id}`), text: t(`modm.intro.step.${id}`) }))} onSamples={() => setSamplesOpen(true)} onClose={() => setGuide(false)} />}
        {tab === 'model' && <ModelPanel p={problem} update={edit} />}
        {tab === 'goals' && <GoalsPanel p={problem} update={edit} />}
        {tab === 'method' && <MethodPanel p={problem} update={edit} />}
        {tab === 'solution' && !run && SOLVING}
        {tab === 'solution' && run && (
          <ModmErrorBoundary resetKey={run} fallback={<p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm leading-6 text-rose-900">{t('modm.ui.viewError')}</p>}>
            <Suspense fallback={SOLVING}>
              <ModmSolutionView problem={problem} run={run} onGoTo={setTab} onExport={openExport} active={active} />
            </Suspense>
          </ModmErrorBoundary>
        )}

        {next && (
          <div className="mt-6 flex justify-end print:hidden">
            <Button variant="primary" onClick={() => setTab(next.id)}>{t('nav.next', { tab: t(`modm.tab.${next.id}`) })}<Next size={16} /></Button>
          </div>
        )}
        <p className="mt-6 text-center text-xs text-stone-400 print:hidden">{t('editor.saved')}</p>
      </main>

      {/* mobile bottom navigation */}
      <nav aria-label={t('nav.tabsMobile')} className="fixed inset-x-0 bottom-0 z-40 print:hidden border-t border-stone-200 bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
        <div className="grid grid-cols-4">
          {TABS.map(({ id, icon: Icon }) => (
            <button key={id} type="button" onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}
              className={cx('relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium', tab === id ? 'text-primary' : 'text-stone-500')}>
              <span className={cx('grid h-7 w-14 place-items-center rounded-full transition-all duration-200', tab === id && 'bg-primary-soft')}><Icon size={20} aria-hidden /></span>
              {t(`modm.tab.${id}`)}
              {issuesPerTab[id] > 0 && <span className="absolute top-1 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[10px] text-white ltr:ms-7 rtl:me-7">{toLocaleDigits(String(issuesPerTab[id]), lang)}</span>}
            </button>
          ))}
        </div>
      </nav>

      {errors}
      {exporting && <Suspense fallback={null}><ExportDialog source={{ side: 'modm', problem, run: exporting }} onClose={() => setExporting(null)} onDone={setToast} /></Suspense>}

      {toast && (
        <div role="status" className="fixed inset-x-0 bottom-20 z-50 mx-auto w-fit max-w-[90vw] rounded-full bg-stone-900 px-4 py-2.5 text-sm font-medium text-stone-50 shadow-pop md:bottom-6">{toast}</div>
      )}
    </div>
  );
}
