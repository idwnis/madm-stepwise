import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Heart } from 'lucide-react';
import { SettingsProvider } from './settings';
import { Header } from './components/Header';
import { EditorPage } from './EditorPage';
import { OfflineNotice } from './offline';
import type { StudyView } from './study/StudyPage';

const STUDY_HASHES: readonly string[] = ['lessons', 'formulas', 'glossary', 'quiz'];
import { decodeProblem, isModm } from '../problem/share';
import type { Problem } from '../problem/model';
import type { ModmProblem } from '../problem/modm/model';
import { sideFromHash, storedSide, type Incoming, type Side } from './side';

const StudyPage = lazy(() => import('./study/StudyPage').then((m) => ({ default: m.StudyPage })));
const ModmEditorPage = lazy(() => import('./modm/ModmEditorPage').then((m) => ({ default: m.ModmEditorPage })));

function Footer() {
  const { t } = useTranslation();
  return (
    <footer className="print:break-inside-avoid print:!mt-3 print:!py-2 mx-auto max-w-6xl px-4 pb-28 md:pb-10">
      <div className="flex flex-col gap-4 border-t border-stone-200/80 pt-6 print:flex-row print:items-center print:justify-between print:pt-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          {/* the brand oxblood (#7A1F2B), in both themes, as the navy Σ tile of the logo */}
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#7A1F2B] text-[#F4EFE6] dark:ring-1 dark:ring-white/15 print:hidden" aria-hidden><Heart size={16} fill="currentColor" /></span>
          <div className="min-w-0">
            <p className="text-sm text-stone-600">{t('app.credit.madeBy')} <span className="font-semibold text-stone-900">{t('app.credit.author')}</span></p>
            <p className="mt-0.5 text-xs leading-5 text-stone-500">{t('app.credit.thanks')}</p>
          </div>
        </div>
        <p className="max-w-md text-xs leading-5 text-stone-500 sm:text-end">{t('app.footer')}</p>
      </div>
    </footer>
  );
}

const studyFromHash = (): StudyView | null => {
  const h = location.hash.slice(1);
  return STUDY_HASHES.includes(h) ? (h as StudyView) : null;
};

export function App() {
  const { t } = useTranslation();
  // both editors stay mounted (hidden) while the other side or the study pages are open, so their undo history survives
  const [study, setStudy] = useState<StudyView | null>(studyFromHash);
  const [cameFromEditor, setCameFromEditor] = useState(false);
  const [side, setSide] = useState<Side>(() => sideFromHash() ?? storedSide());
  // the MODM editor is loaded on its first visit, then kept
  const [modmSeen, setModmSeen] = useState(side === 'modm');
  const [madmIn, setMadmIn] = useState<Incoming<Problem> | null>(null);
  const [modmIn, setModmIn] = useState<Incoming<ModmProblem> | null>(null);
  const seq = useRef(0);
  useEffect(() => {
    try { localStorage.setItem('side', side); } catch { /* storage unavailable: the hash still names the side */ }
    if (side === 'modm') setModmSeen(true);
  }, [side]);

  const sideNow = useRef(side);
  sideNow.current = side;
  /** Show a side. The hash gets a placeholder ("#madm" / "#modm") that the editor replaces with its current tab. */
  const showSide = useCallback((s: Side, how: 'push' | 'replace' = 'push') => {
    if (sideNow.current !== s || studyFromHash()) history[how === 'push' ? 'pushState' : 'replaceState'](null, '', `#${s}`);
    sideNow.current = s;
    setStudy(null);
    setCameFromEditor(false);
    setSide(s);
  }, []);
  /** A problem from a link or file goes to the editor of its own side, which is then shown. */
  const deliver = useCallback((q: Problem | ModmProblem, message: string, how: 'push' | 'replace' = 'push') => {
    seq.current += 1;
    if (isModm(q)) { setModmIn({ problem: q, message, seq: seq.current }); showSide('modm', how); } else { setMadmIn({ problem: q, message, seq: seq.current }); showSide('madm', how); }
  }, [showSide]);

  // a shared link (?p=…) loads its problem once, on its own side, then the address is cleaned
  useEffect(() => {
    const code = new URLSearchParams(location.search).get('p');
    if (!code) return;
    history.replaceState(null, '', location.pathname + location.hash);
    void decodeProblem(code).then((q) => { if (q) deliver(q, t('share.loadedLink'), 'replace'); });
  }, [deliver, t]);

  useEffect(() => {
    const on = () => {
      setStudy(studyFromHash());
      const s = sideFromHash();
      if (s) setSide(s);
    };
    addEventListener('hashchange', on);
    addEventListener('popstate', on);
    return () => { removeEventListener('hashchange', on); removeEventListener('popstate', on); };
  }, []);
  const openStudy = (v: StudyView) => {
    // one history entry for the whole study area, so "back" returns to the editor
    if (!study) { setCameFromEditor(true); history.pushState(null, '', `#${v}`); } else if (v !== study) history.replaceState(null, '', `#${v}`);
    setStudy(v);
    window.scrollTo({ top: 0 });
  };
  const back = () => {
    if (cameFromEditor) history.back();
    else { history.pushState(null, '', side === 'modm' ? '#modm' : '#data'); dispatchEvent(new PopStateEvent('popstate')); }
    setCameFromEditor(false);
  };
  return (
    <SettingsProvider>
      <Header onStudy={() => openStudy('lessons')} studyOpen={!!study} side={side} onSide={(s) => showSide(s)} />
      <div hidden={!!study || side !== 'madm'}>
        <EditorPage active={!study && side === 'madm'} incoming={madmIn} onOpenElsewhere={(q, m) => deliver(q, m)} />
      </div>
      {modmSeen && (
        <div hidden={!!study || side !== 'modm'}>
          <Suspense fallback={null}>
            <ModmEditorPage active={!study && side === 'modm'} incoming={modmIn} onOpenElsewhere={(q, m) => deliver(q, m)} />
          </Suspense>
        </div>
      )}
      {study && <Suspense fallback={null}><StudyPage view={study} onView={openStudy} onBack={back} /></Suspense>}
      <Footer />
      <OfflineNotice />
    </SettingsProvider>
  );
}
