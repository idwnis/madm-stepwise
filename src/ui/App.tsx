import { lazy, Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Heart } from 'lucide-react';
import { SettingsProvider } from './settings';
import { Header } from './components/Header';
import { EditorPage } from './EditorPage';
import { OfflineNotice } from './offline';
import type { StudyView } from './study/StudyPage';

const StudyPage = lazy(() => import('./study/StudyPage').then((m) => ({ default: m.StudyPage })));

function Footer() {
  const { t } = useTranslation();
  return (
    <footer className="mx-auto max-w-6xl px-4 pb-28 md:pb-10">
      <div className="flex flex-col gap-4 border-t border-stone-200/80 pt-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary print:hidden" aria-hidden><Heart size={16} /></span>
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
  return h === 'glossary' || h === 'quiz' ? h : null;
};

export function App() {
  // the editor stays mounted while the study pages are open, so its undo history survives
  const [study, setStudy] = useState<StudyView | null>(studyFromHash);
  const [cameFromEditor, setCameFromEditor] = useState(false);
  useEffect(() => {
    const on = () => setStudy(studyFromHash());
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
    else { history.pushState(null, '', '#data'); dispatchEvent(new PopStateEvent('popstate')); }
    setCameFromEditor(false);
  };
  return (
    <SettingsProvider>
      <Header onStudy={() => openStudy('glossary')} studyOpen={!!study} />
      <div hidden={!!study}><EditorPage /></div>
      {study && <Suspense fallback={null}><StudyPage view={study} onView={openStudy} onBack={back} /></Suspense>}
      <Footer />
      <OfflineNotice />
    </SettingsProvider>
  );
}
