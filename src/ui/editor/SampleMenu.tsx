import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { BookOpen, ChevronDown, FlaskConical } from 'lucide-react';
import {
  DropdownMenu, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/tailgrids/dropdown';
import { SAMPLES, type Sample } from '../../samples';
import { toLocaleDigits } from '../../i18n';
import { useSettings } from '../settings';
import { Button } from '../components/ui';

/** Worked examples first; the method comparison and the end-of-chapter exercise after them. */
const PRACTICE = new Set(['cars-compare', 'house', 'company']);

/** "Example 1-6 · p. 26", the line under a sample's name (a problem that is not from the book has no page). */
export function sampleSource(s: Sample, t: TFunction, lang: 'fa' | 'en') {
  const ref = t(`${s.titleKey}.ref`);
  return s.page === undefined ? ref : `${ref} · ${t('preview.page', { page: toLocaleDigits(String(s.page), lang) })}`;
}

function Item({ s }: { s: Sample }) {
  const { t } = useTranslation();
  const { lang } = useSettings();
  const Icon = PRACTICE.has(s.id) ? FlaskConical : BookOpen;
  return (
    <DropdownMenuItem id={s.id} textValue={t(s.titleKey)} className="items-start gap-3 rounded-lg px-2.5 py-2.5">
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary" aria-hidden><Icon size={16} /></span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="truncate font-medium text-title">{t(s.titleKey)}</span>
          <span className="ms-auto shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground ring-1 ring-inset ring-border">{t(`${s.titleKey}.topic`)}</span>
        </span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">{sampleSource(s, t, lang)}</span>
      </span>
    </DropdownMenuItem>
  );
}

/** The textbook examples, as a Tailgrids dropdown menu. `open` is controlled so the intro can open it too. */
export function SampleMenu({ open, onOpenChange, onPick }: { open: boolean; onOpenChange: (open: boolean) => void; onPick: (id: string) => void }) {
  const { t } = useTranslation();
  const examples = SAMPLES.filter((s) => !PRACTICE.has(s.id));
  const practice = SAMPLES.filter((s) => PRACTICE.has(s.id));
  return (
    <DropdownMenuTrigger isOpen={open} onOpenChange={onOpenChange}>
      <Button size="sm" variant="secondary" className="gap-1.5" aria-label={t('samples.open')}>
        <BookOpen size={16} />
        <span>{t('samples.trigger')}</span>
        <ChevronDown size={14} className="text-muted-foreground" />
      </Button>
      <DropdownMenu placement="bottom start" onAction={(key) => onPick(String(key))} aria-label={t('samples.trigger')}
        className="w-[min(24rem,calc(100vw-2rem))] max-h-[min(70vh,34rem)] border border-border p-1.5 shadow-pop">
        <DropdownMenuGroup aria-label={t('samples.examples')}>
          <DropdownMenuLabel className="px-2.5 pt-1.5 pb-1 text-xs font-medium">{t('samples.examples')}</DropdownMenuLabel>
          {examples.map((s) => <Item key={s.id} s={s} />)}
        </DropdownMenuGroup>
        <DropdownMenuSeparator className="my-1.5" />
        <DropdownMenuGroup aria-label={t('samples.practice')}>
          <DropdownMenuLabel className="px-2.5 pt-1.5 pb-1 text-xs font-medium">{t('samples.practice')}</DropdownMenuLabel>
          {practice.map((s) => <Item key={s.id} s={s} />)}
        </DropdownMenuGroup>
      </DropdownMenu>
    </DropdownMenuTrigger>
  );
}
