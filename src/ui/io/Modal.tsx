import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, Heading, Modal as AriaModal, ModalOverlay } from 'react-aria-components';
import { X } from 'lucide-react';
import { IconButton } from '../components/ui';

export function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <ModalOverlay isOpen isDismissable onOpenChange={(o) => { if (!o) onClose(); }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/40 dark:bg-black/60 sm:items-center sm:p-4 print:hidden">
      <AriaModal className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-border bg-surface-raised shadow-pop sm:rounded-3xl">
        <Dialog className="flex min-h-0 flex-col outline-none">
          <div className="flex items-center gap-3 border-b border-stone-200 px-5 py-3">
            <Heading slot="title" className="me-auto flex items-center gap-2 text-base font-semibold text-title before:size-[7px] before:rotate-45 before:bg-saffron">{title}</Heading>
            <IconButton label={t('export.close')} onClick={onClose}><X size={18} /></IconButton>
          </div>
          <div className="min-h-0 overflow-y-auto px-5 py-5">{children}</div>
          {footer && <div className="flex flex-wrap items-center gap-3 border-t border-stone-200 px-5 py-3.5 pb-[max(.875rem,env(safe-area-inset-bottom))]">{footer}</div>}
        </Dialog>
      </AriaModal>
    </ModalOverlay>
  );
}
