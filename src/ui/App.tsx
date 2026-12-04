import { lazy, Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SettingsProvider } from './settings';
import { Header } from './components/Header';
import { EditorPage } from './EditorPage';
import type { StudyView } from './study/StudyPage';

const StudyPage = lazy(() => import('./study/StudyPage').then((m) => ({ default: m.StudyPage })));

function Footer() {
  const { t } = useTranslation();
  return <footer className="mx-auto hidden max-w-6xl px-4 pb-8 text-xs text-stone-500 md:block">{t('app.footer')}</footer>;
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
    </SettingsProvider>
  );
}
