/** Choosing a qualitative criterion's score range, and the user's own ranges (remembered in this browser). */
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, X } from 'lucide-react';
import { z } from 'zod';
import type { ScoreRange } from '../../engine/core/types';
import type { Problem } from '../../problem/model';
import { ownRanges, parseRange, rangeKey, READY_RANGES, usedRanges } from '../../problem/ranges';
import { toLocaleDigits } from '../../i18n';
import { useSettings } from '../settings';
import { Button, Field, IconButton, Select, TextInput } from '../components/ui';

const KEY = 'madm.ranges.v1';
const schema = z.array(z.object({ min: z.number().min(0), max: z.number() }).refine((r) => r.min < r.max));

function load(): ScoreRange[] {
  try {
    const r = schema.safeParse(JSON.parse(localStorage.getItem(KEY) ?? '[]'));
    return r.success ? r.data : [];
  } catch { return []; }
}

/** The ranges the user added. A browser that refuses to store them keeps them until the page closes. */
export function useSavedRanges() {
  const [saved, setSaved] = useState(load);
  const store = (next: ScoreRange[]) => {
    setSaved(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* not remembered */ }
  };
  return {
    saved,
    add: (r: ScoreRange) => { if (!saved.some((x) => rangeKey(x) === rangeKey(r))) store([...saved, r]); },
    remove: (r: ScoreRange) => store(saved.filter((x) => rangeKey(x) !== rangeKey(r))),
  };
}
export type SavedRanges = ReturnType<typeof useSavedRanges>;

/** "1 to 100" in the current language and digits; use `.text(range)` or `.params(range)` for a longer message. */
export function useRangeText() {
  const { t } = useTranslation();
  const { lang } = useSettings();
  const num = (x: number) => (lang === 'fa' ? toLocaleDigits(String(x).replace('.', '٫'), lang) : String(x));
  const params = (r: ScoreRange) => ({ min: num(r.min), max: num(r.max) });
  return { params, text: (r: ScoreRange) => t('editor.range.text', params(r)) };
}

const BOOK = 'book', MANAGE = 'manage';

export function RangeField({ p, value, ranges, onChange }: { p: Problem; value: ScoreRange | undefined; ranges: SavedRanges; onChange: (r: ScoreRange | undefined) => void }) {
  const { t } = useTranslation();
  const { text } = useRangeText();
  const [managing, setManaging] = useState(false);
  const own = ownRanges(ranges.saved, p);
  const option = (r: ScoreRange) => <option key={rangeKey(r)} value={rangeKey(r)}>{text(r)}</option>;
  return (
    <div className="mt-2">
      <Field label={t('editor.range')}>
        <Select value={value ? rangeKey(value) : BOOK} className="!h-9 text-sm" title={t('editor.range.clearNote')}
          onChange={(e) => {
            const k = e.target.value;
            if (k === MANAGE) { setManaging(true); return; }
            onChange([...READY_RANGES, ...own].find((r) => rangeKey(r) === k));
          }}>
          <option value={BOOK}>{t('editor.range.book')}</option>
          <optgroup label={t('editor.range.ready')}>{READY_RANGES.map(option)}</optgroup>
          {own.length > 0 && <optgroup label={t('editor.range.own')}>{own.map(option)}</optgroup>}
          <option value={MANAGE}>{t('editor.range.manage')}</option>
        </Select>
      </Field>
      {managing && <RangeManager p={p} own={own} ranges={ranges} onClose={() => setManaging(false)} onAdd={(r) => { ranges.add(r); onChange(r); setManaging(false); }} />}
      <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{t('editor.range.effect')}</p>
    </div>
  );
}

function RangeManager({ p, own, ranges, onAdd, onClose }: { p: Problem; own: ScoreRange[]; ranges: SavedRanges; onAdd: (r: ScoreRange) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const { text } = useRangeText();
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [error, setError] = useState<string | null>(null);
  const used = new Set(usedRanges(p).map(rangeKey));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const r = parseRange(min, max);
    if (typeof r === 'string') setError(r); else onAdd(r);
  };
  const input = (value: string, set: (v: string) => void, first = false) => (
    <TextInput value={value} inputMode="decimal" dir="ltr" autoComplete="off" autoFocus={first} aria-invalid={!!error} className="!h-9 text-center"
      onChange={(e) => { set(e.target.value); setError(null); }} />
  );
  return (
    <form onSubmit={submit} className="mt-2 rounded-xl border border-stone-200 bg-surface p-3">
      <div className="grid grid-cols-2 gap-2">
        <Field label={t('editor.range.min')}>{input(min, setMin, true)}</Field>
        <Field label={t('editor.range.max')}>{input(max, setMax)}</Field>
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-rose-800">{t(error)}</p>}
      <div className="mt-2 flex gap-1.5">
        <button type="submit" className="inline-flex h-8 items-center gap-1 rounded-xl bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary-strong"><Plus size={16} />{t('editor.range.add')}</button>
        <Button size="sm" variant="ghost" onClick={onClose}>{t('editor.range.close')}</Button>
      </div>
      {own.length > 0 && (
        <ul aria-label={t('editor.range.own')} className="mt-3 flex flex-wrap gap-1.5 border-t border-stone-200 pt-2.5">
          {own.map((r) => {
            const inUse = used.has(rangeKey(r));
            return (
              <li key={rangeKey(r)} title={inUse ? t('editor.range.inUse') : undefined} className="inline-flex items-center rounded-lg bg-stone-100 ps-2.5 text-xs text-stone-700">
                {text(r)}
                <IconButton label={t('editor.removeNamed', { name: text(r) })} className="!h-7 !w-7" disabled={inUse} onClick={() => ranges.remove(r)}><X size={14} /></IconButton>
              </li>
            );
          })}
        </ul>
      )}
    </form>
  );
}
