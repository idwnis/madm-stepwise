import { useTranslation } from 'react-i18next';
import { BookOpen, ChevronDown } from 'lucide-react';
import {
  DropdownMenu, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger,
} from '@/components/tailgrids/dropdown';
import { MODM_SAMPLES } from '../../samples/ch2';
import { toLocaleDigits } from '../../i18n';
import { useSettings } from '../settings';
import { Button } from '../components/ui';

/** The chapter 2 textbook examples, a dropdown like the MADM `SampleMenu`. */
export function ModmSampleMenu({ open, onOpenChange, onPick }: { open?: boolean; onOpenChange?: (open: boolean) => void; onPick: (id: string) => void }) {
  const { t } = useTranslation();
  const { lang } = useSettings();
  return (
    <DropdownMenuTrigger isOpen={open} onOpenChange={onOpenChange}>
      <Button size="sm" variant="secondary" className="gap-1.5" aria-label={t('modm.samples.open')}>
        <BookOpen size={16} />
        <span>{t('modm.samples.trigger')}</span>
        <ChevronDown size={14} className="text-muted-foreground" />
      </Button>
      <DropdownMenu placement="bottom start" onAction={(key) => onPick(String(key))} aria-label={t('modm.samples.trigger')}
        className="w-[min(24rem,calc(100vw-2rem))] max-h-[min(70vh,34rem)] border border-border p-1.5 shadow-pop">
        <DropdownMenuGroup aria-label={t('modm.samples.trigger')}>
          <DropdownMenuLabel className="px-2.5 pt-1.5 pb-1 text-xs font-medium">{t('modm.samples.trigger')}</DropdownMenuLabel>
          {MODM_SAMPLES.map((s) => (
            <DropdownMenuItem key={s.id} id={s.id} textValue={t(s.titleKey)} className="items-start gap-3 rounded-lg px-2.5 py-2.5">
              <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary" aria-hidden><BookOpen size={16} /></span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2">
                  <span className="truncate font-medium text-title">{t(s.titleKey)}</span>
                  <span className="ms-auto shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground ring-1 ring-inset ring-border">{t(`${s.titleKey}.topic`)}</span>
                </span>
                <span className="mt-0.5 block truncate text-xs text-muted-foreground">{t('preview.page', { page: toLocaleDigits(String(s.page), lang) })}</span>
              </span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenu>
    </DropdownMenuTrigger>
  );
}
