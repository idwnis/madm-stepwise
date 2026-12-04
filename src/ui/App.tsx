import { useTranslation } from 'react-i18next';
import { SettingsProvider } from './settings';
import { Header } from './components/Header';
import { PreviewPage } from './PreviewPage';

function Footer() {
  const { t } = useTranslation();
  return <footer className="mx-auto max-w-5xl px-4 pb-8 pt-2 text-xs text-stone-500">{t('app.footer')}</footer>;
}

export function App() {
  return (
    <SettingsProvider>
      <Header />
      <PreviewPage />
      <Footer />
    </SettingsProvider>
  );
}
