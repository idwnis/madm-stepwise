import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle, BookOpen, ChevronLeft, ChevronRight, Download, FilePlus2, FolderOpen, Link2, Redo2, Scale, Sigma, Table2, Trophy, Undo2 } from 'lucide-react';
import { decodeProblem, encodeProblem, fromJSON, toJSON } from '../problem/share';
import { SAMPLES } from '../samples';
import { blankProblem } from '../problem/model';
import { needsMatrix, runProblem } from '../problem/run';
import { toLocaleDigits } from '../i18n';
import { useSettings } from './settings';
import { useProblem } from './editor/useProblem';
import { DataPanel, useDefaultNames } from './editor/DataPanel';
import { WeightsPanel } from './editor/WeightsPanel';
import { MethodsPanel } from './editor/MethodsPanel';
import { issueTab, type TabId } from './solution/issueTab';

const SolutionView = lazy(() => import('./solution/SolutionView').then((m) => ({ default: m.SolutionView })));
import { Button, IconButton, Select, cx } from './components/ui';

const TABS: { id: TabId; icon: typeof Table2 }[] = [
  { id: 'data', icon: Table2 },
  { id: 'weights', icon: Scale },
  { id: 'methods', icon: Sigma },
  { id: 'solution', icon: Trophy },
];
const tabFromHash = (): TabId => {
  const h = location.hash.slice(1);
  return (TABS.find((x) => x.id === h)?.id) ?? 'data';
};

export function EditorPage() {
  const { t } = useTranslation();
  const { lang, opts, dir } = useSettings();
  const names = useDefaultNames();
  const { problem, update, undo, redo, canUndo, canRedo } = useProblem(lang);
  const [tab, setTabState] = useState<TabId>(tabFromHash);
  const [toast, setToast] = useState<string | null>(null);
  const run = useMemo(() => runProblem(problem, opts), [problem, opts]);
  const needed = needsMatrix(problem);

  const setTab = (id: TabId) => {
    if (id !== tab) history.pushState(null, '', `#${id}`);
    setTabState(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  useEffect(() => {
    const on = () => setTabState(tabFromHash());
    addEventListener('popstate', on);
    return () => removeEventListener('popstate', on);
  }, []);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, [undo, redo]);
  // a shared link (?p=…) loads its problem once, then the address is cleaned
  useEffect(() => {
    const code = new URLSearchParams(location.search).get('p');
    if (!code) return;
    void decodeProblem(code).then((q) => {
      if (q) { update(() => q); setToast(t('share.loadedLink')); }
      history.replaceState(null, '', location.pathname + location.hash);
    });
  }, [update, t]);
  useEffect(() => { if (!toast) return; const id = setTimeout(() => setToast(null), 2500); return () => clearTimeout(id); }, [toast]);

  const issuesPerTab: Record<TabId, number> = { data: 0, weights: 0, methods: 0, solution: 0 };
  for (const i of run.inputIssues) if (i.code !== 'editor.cellsInvalid') issuesPerTab[issueTab(i.code)] += 1;
  issuesPerTab.data += run.cellErrors.length;
  const winners = run.results.length
    ? [...new Set(run.results.flatMap((r) => r.ranking.order.filter((i) => r.ranking.ranks[i] === 1)))].map((i) => problem.alternatives[i]).join('، ')
    : null;
  const totalIssues = issuesPerTab.data + issuesPerTab.weights;
  const idx = TABS.findIndex((x) => x.id === tab);
  const next = TABS[idx + 1];
  const Next = dir === 'rtl' ? ChevronLeft : ChevronRight;

  const saveFile = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([toJSON(problem)], { type: 'application/json' }));
    a.download = 'madm-problem.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const openFile = (file: File | undefined) => {
    if (!file) return;
    void file.text().then((text) => {
      const q = fromJSON(text);
      if (q) { update(() => q); setToast(t('editor.loaded', { title: file.name })); } else setToast(t('share.badFile'));
    });
  };
  const copyLink = async () => {
    const url = `${location.origin}${location.pathname}?p=${await encodeProblem(problem)}#data`;
    try { await navigator.clipboard.writeText(url); setToast(t('share.copied')); } catch { prompt(t('share.link'), url); }
  };

  const loadSample = (id: string) => {
    const s = SAMPLES.find((x) => x.id === id);
    if (!s) return;
    update(() => s.problem(lang));
    setToast(t('editor.loaded', { title: t(s.titleKey) }));
  };

  return (
    <div className="pb-24 md:pb-10">
      {/* problem toolbar */}
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 pt-4 print:hidden">
        <div className="flex min-w-0 basis-full items-center gap-2 sm:basis-0 sm:flex-1">
          <BookOpen size={18} className="shrink-0 text-stone-500" aria-hidden />
          <Select value="" aria-label={t('editor.sample')} className="!h-9 w-full max-w-md text-sm" onChange={(e) => loadSample(e.target.value)}>
            <option value="" disabled>{t('editor.sample.placeholder')}</option>
            {SAMPLES.map((s) => <option key={s.id} value={s.id}>{t(s.titleKey)} — {t('preview.page', { page: toLocaleDigits(String(s.page), lang) })}</option>)}
          </Select>
        </div>
        <div className="flex w-full items-center gap-1 sm:w-auto">
          <Button size="sm" variant="ghost" onClick={() => { if (confirm(t('editor.confirmNew'))) update(() => blankProblem(names)); }}>
            <FilePlus2 size={16} /><span>{t('editor.new')}</span>
          </Button>
          <IconButton label={t('share.save')} onClick={saveFile}><Download size={17} /></IconButton>
          <label className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-stone-700 hover:bg-stone-100 focus-within:outline-2 focus-within:outline-accent" title={t('share.open')}>
            <FolderOpen size={17} aria-hidden />
            <input type="file" accept="application/json,.json" className="sr-only" aria-label={t('share.open')} onChange={(e) => { openFile(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          <IconButton label={t('share.link')} onClick={() => void copyLink()}><Link2 size={17} /></IconButton>
          <span className="mx-1 h-5 w-px bg-stone-200" aria-hidden />
          <IconButton label={t('editor.undo')} disabled={!canUndo} onClick={undo}><Undo2 size={17} className="rtl:-scale-x-100" /></IconButton>
          <IconButton label={t('editor.redo')} disabled={!canRedo} onClick={redo}><Redo2 size={17} className="rtl:-scale-x-100" /></IconButton>
        </div>
      </div>

      {/* desktop tabs */}
      <nav aria-label={t('nav.tabs')} className="sticky top-0 z-30 mt-3 hidden print:!hidden border-b border-stone-200 bg-stone-50/90 backdrop-blur md:block">
        <div className="mx-auto flex max-w-6xl items-center gap-1 px-4">
          {TABS.map(({ id, icon: Icon }, k) => (
            <button key={id} type="button" onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}
              className={cx('relative flex items-center gap-2 px-3 py-3 text-sm font-medium transition-colors',
                tab === id ? 'text-accent after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:rounded-full after:bg-accent' : 'text-stone-600 hover:text-stone-900')}>
              <span className={cx('grid h-5 w-5 place-items-center rounded-full text-[11px]', tab === id ? 'bg-accent text-white' : 'bg-stone-200 text-stone-700')}>{toLocaleDigits(String(k + 1), lang)}</span>
              <Icon size={16} aria-hidden />{t(`editor.tab.${id}`)}
              {issuesPerTab[id] > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[11px] text-white">{toLocaleDigits(String(issuesPerTab[id]), lang)}</span>}
            </button>
          ))}
          {tab !== 'solution' && (
            <button type="button" onClick={() => setTab('solution')}
              className={cx('ms-auto flex max-w-xs items-center gap-2 truncate rounded-full px-3 py-1 text-sm', totalIssues ? 'bg-rose-50 text-rose-800' : winners ? 'bg-emerald-50 text-emerald-800' : 'text-stone-500')}>
              {totalIssues ? <AlertCircle size={15} /> : <Trophy size={15} />}
              <span className="truncate">{totalIssues ? t('editor.issueCount', { count: toLocaleDigits(String(totalIssues), lang) }) : winners ?? t('solution.noResult')}</span>
            </button>
          )}
        </div>
      </nav>

      <main id="main" className="mx-auto max-w-6xl px-4 pt-4 md:pt-6">
        {/* mobile live status */}
        {tab !== 'solution' && (winners || totalIssues > 0) && (
          <button type="button" onClick={() => setTab('solution')}
            className={cx('mb-4 flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-start text-sm md:hidden print:hidden', totalIssues ? 'bg-rose-50 text-rose-800' : 'bg-emerald-50 text-emerald-900')}>
            {totalIssues ? <AlertCircle size={16} className="shrink-0" /> : <Trophy size={16} className="shrink-0" />}
            <span className="min-w-0 flex-1 truncate">{totalIssues ? t('editor.issueCount', { count: toLocaleDigits(String(totalIssues), lang) }) : `${t('solution.best')}: ${winners}`}</span>
            <Next size={16} className="shrink-0" />
          </button>
        )}

        {tab === 'data' && <DataPanel p={problem} update={update} errors={run.cellErrors} needed={needed} />}
        {tab === 'weights' && <WeightsPanel p={problem} update={update} />}
        {tab === 'methods' && <MethodsPanel p={problem} update={update} />}
        {tab === 'solution' && (
          <Suspense fallback={<div className="h-64 rounded-2xl border border-stone-200 bg-white" aria-busy="true" />}>
            <SolutionView problem={problem} run={run} onGoTo={setTab} />
          </Suspense>
        )}

        {next && (
          <div className="mt-6 flex justify-end print:hidden">
            <Button variant="primary" onClick={() => setTab(next.id)}>{t('nav.next', { tab: t(`editor.tab.${next.id}`) })}<Next size={16} /></Button>
          </div>
        )}
        <p className="mt-6 text-center text-xs text-stone-400 print:hidden">{t('editor.saved')}</p>
      </main>

      {/* mobile bottom navigation */}
      <nav aria-label={t('nav.tabsMobile')} className="fixed inset-x-0 bottom-0 z-40 print:hidden border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <div className="grid grid-cols-4">
          {TABS.map(({ id, icon: Icon }) => (
            <button key={id} type="button" onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}
              className={cx('relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium', tab === id ? 'text-accent' : 'text-stone-500')}>
              <span className={cx('grid h-7 w-12 place-items-center rounded-full transition-colors', tab === id && 'bg-accent-soft')}><Icon size={19} aria-hidden /></span>
              {t(`editor.tab.${id}`)}
              {issuesPerTab[id] > 0 && <span className="absolute top-1 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[10px] text-white ltr:ms-7 rtl:me-7">{toLocaleDigits(String(issuesPerTab[id]), lang)}</span>}
            </button>
          ))}
        </div>
      </nav>

      {toast && (
        <div role="status" className="fixed inset-x-0 bottom-20 z-50 mx-auto w-fit max-w-[90vw] rounded-full bg-stone-900 px-4 py-2 text-sm text-white shadow-lg md:bottom-6">{toast}</div>
      )}
    </div>
  );
}
