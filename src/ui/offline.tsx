import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CircleCheck, RefreshCw, X } from 'lucide-react';
import { Button, IconButton } from './components/ui';

type State = { kind: 'idle' } | { kind: 'ready' } | { kind: 'update'; worker: ServiceWorker };

/**
 * Registers the service worker that offline.ts (the Vite plugin) writes (production builds only), and reports two moments:
 * the first time the app becomes available offline, and when a newer version is waiting to take over.
 */
function useServiceWorker() {
  const [state, setState] = useState<State>({ kind: 'idle' });
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      const watch = (w: ServiceWorker) => w.addEventListener('statechange', () => {
        if (w.state !== 'installed') return;
        // a worker already controls the page: this one is an update; otherwise it is the first install
        if (navigator.serviceWorker.controller) setState({ kind: 'update', worker: w });
        else setState({ kind: 'ready' });
      });
      if (reg.waiting && navigator.serviceWorker.controller) setState({ kind: 'update', worker: reg.waiting });
      if (reg.installing) watch(reg.installing);
      reg.addEventListener('updatefound', () => { if (reg.installing) watch(reg.installing); });
    }).catch(() => { /* offline support is a bonus: the app works without it */ });
  }, []);
  useEffect(() => {
    if (state.kind !== 'ready') return;
    const id = setTimeout(() => setState({ kind: 'idle' }), 5000);
    return () => clearTimeout(id);
  }, [state]);
  return [state, setState] as const;
}

/**
 * Lets the waiting worker take over, then reloads once it does. Only here, after the user asked: the first
 * install also changes the controller (clients.claim), and that must not reload the page.
 */
function applyUpdate(worker: ServiceWorker) {
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
  worker.postMessage('skip-waiting');
}

/** A small card at the bottom of the screen: "works offline now", or "a new version is ready". */
export function OfflineNotice() {
  const { t } = useTranslation();
  const [state, setState] = useServiceWorker();
  if (state.kind === 'idle') return null;
  const update = state.kind === 'update';
  return (
    <div role="status" className="fixed inset-x-0 bottom-20 z-50 mx-auto flex w-fit max-w-[calc(100vw-2rem)] items-center gap-3 rounded-2xl border border-border bg-popover py-2.5 ps-3.5 pe-2 text-sm text-popover-foreground shadow-pop md:bottom-6 print:hidden">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary" aria-hidden>
        {update ? <RefreshCw size={16} /> : <CircleCheck size={16} />}
      </span>
      <span className="min-w-0">{update ? t('app.update.ready') : t('app.offline.ready')}</span>
      {update && <Button size="sm" variant="primary" onClick={() => applyUpdate(state.worker)}>{t('app.update.reload')}</Button>}
      <IconButton label={t('app.update.later')} onClick={() => setState({ kind: 'idle' })}><X size={16} /></IconButton>
    </div>
  );
}
