import { useTranslation } from 'react-i18next';
import { SettingsProvider } from './settings';
import { Header } from './components/Header';
import { EditorPage } from './EditorPage';

function Footer() {
  const { t } = useTranslation();
  return <footer className="mx-auto hidden max-w-6xl px-4 pb-8 text-xs text-stone-500 md:block">{t('app.footer')}</footer>;
}

export function App() {
  return (
    <SettingsProvider>
      <Header />
      <EditorPage />
      <Footer />
    </SettingsProvider>
  );
}
