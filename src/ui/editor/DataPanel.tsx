import { useRef, type ClipboardEvent, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { SCALE_LABELS, type Problem } from '../../problem/model';
import { addAlternative, addCriterion, moveAlternative, moveCriterion, pasteBlock, removeAlternative, removeCriterion, setCell, updateCriterion } from '../../problem/ops';
import { columnSource, type CellError } from '../../problem/run';
import { DEFAULT_SCALE } from '../../engine/preprocess/qualitative';
import { toLocaleDigits } from '../../i18n';
import { useSettings } from '../settings';
import { Badge, Button, Card, Field, IconButton, Segmented, Select, TextInput, cx } from '../components/ui';
import { toScaleLabel } from './labels';
import { RangeField, useRangeText, useSavedRanges } from './ranges';

type Update = (f: (p: Problem) => Problem, coalesce?: string) => void;

export function useDefaultNames() {
  const { t } = useTranslation();
  const { lang } = useSettings();
  return {
    alt: (i: number) => t('editor.defaultAlt', { no: toLocaleDigits(String(i + 1), lang) }),
    crit: (j: number) => t('editor.defaultCrit', { no: toLocaleDigits(String(j + 1), lang) }),
  };
}

function Alternatives({ p, update }: { p: Problem; update: Update }) {
  const { t } = useTranslation();
  const { lang } = useSettings();
  const names = useDefaultNames();
  const m = p.alternatives.length;
  return (
    <Card title={<>{t('editor.alternatives')} <Badge className="ms-1">{toLocaleDigits(String(m), lang)}</Badge></>}
      action={<Button size="sm" onClick={() => update((q) => addAlternative(q, names.alt(q.alternatives.length)))}><Plus size={16} />{t('editor.addAlternative')}</Button>}>
      <ol className="space-y-2">
        {p.alternatives.map((a, i) => (
          <li key={i} className="flex items-center gap-1.5">
            <span className="w-7 shrink-0 text-center text-xs font-medium text-stone-500">{toLocaleDigits(String(i + 1), lang)}</span>
            <TextInput value={a} aria-label={`${t('editor.name')} ${i + 1}`} aria-invalid={!a.trim()}
              onChange={(e) => { const v = e.target.value; update((q) => ({ ...q, alternatives: q.alternatives.map((x, k) => (k === i ? v : x)) }), `alt-${i}`); }} />
            <IconButton label={t('editor.moveEarlier')} disabled={i === 0} onClick={() => update((q) => moveAlternative(q, i, -1))}><ArrowUp size={16} /></IconButton>
            <IconButton label={t('editor.moveLater')} disabled={i === m - 1} onClick={() => update((q) => moveAlternative(q, i, 1))}><ArrowDown size={16} /></IconButton>
            <IconButton label={t('editor.removeNamed', { name: a })} variant="danger" disabled={m <= 1} onClick={() => update((q) => removeAlternative(q, i))}><Trash2 size={16} /></IconButton>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function Criteria({ p, update }: { p: Problem; update: Update }) {
  const { t } = useTranslation();
  const { lang, dir } = useSettings();
  const names = useDefaultNames();
  const n = p.criteria.length;
  const ranges = useSavedRanges();
  const Earlier = dir === 'rtl' ? ArrowRight : ArrowLeft;
  const Later = dir === 'rtl' ? ArrowLeft : ArrowRight;
  return (
    <Card title={<>{t('editor.criteria')} <Badge className="ms-1">{toLocaleDigits(String(n), lang)}</Badge></>}
      action={<Button size="sm" onClick={() => update((q) => addCriterion(q, names.crit(q.criteria.length)))}><Plus size={16} />{t('editor.addCriterion')}</Button>}>
      <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {p.criteria.map((c, j) => (
          <li key={j} className="rounded-xl border border-stone-200 bg-stone-50/60 p-3">
            <div className="flex items-center gap-1.5">
              <span className="w-6 shrink-0 text-center text-xs font-medium text-stone-500">{toLocaleDigits(`C${j + 1}`, lang)}</span>
              <TextInput value={c.name} aria-label={`${t('editor.name')} C${j + 1}`} aria-invalid={!c.name.trim()}
                onChange={(e) => { const v = e.target.value; update((q) => updateCriterion(q, j, { name: v }), `crit-${j}`); }} />
              {/* one control that reads as "move this column": the arrows point the way the column moves in the matrix */}
              <div role="group" aria-label={t('editor.reorderColumn', { name: c.name })} title={t('editor.reorderColumn', { name: c.name })}
                className="flex shrink-0 items-center rounded-lg bg-surface ring-1 ring-inset ring-stone-200">
                <IconButton label={t('editor.moveEarlier')} className="!h-8 !w-8" disabled={j === 0} onClick={() => update((q) => moveCriterion(q, j, -1))}><Earlier size={16} /></IconButton>
                <span className="h-4 w-px bg-stone-200" aria-hidden />
                <IconButton label={t('editor.moveLater')} className="!h-8 !w-8" disabled={j === n - 1} onClick={() => update((q) => moveCriterion(q, j, 1))}><Later size={16} /></IconButton>
              </div>
              <IconButton label={t('editor.removeNamed', { name: c.name })} variant="danger" disabled={n <= 1} onClick={() => update((q) => removeCriterion(q, j))}><Trash2 size={16} /></IconButton>
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <Field label={t('editor.kind')}>
                <Segmented size="sm" label={t('editor.kind')} value={c.kind} onChange={(kind) => update((q) => updateCriterion(q, j, { kind }))}
                  options={[{ value: 'quantitative', text: t('kind.quantitative') }, { value: 'qualitative', text: t('kind.qualitative'), title: t('editor.kindChangeNote') }]} />
              </Field>
              <Field label={t('editor.direction')}>
                <Segmented size="sm" label={t('editor.direction')} value={c.direction} onChange={(direction) => update((q) => updateCriterion(q, j, { direction }))}
                  options={[{ value: 'positive', label: t('direction.positive'), text: <><span aria-hidden>+</span> <span className="font-normal">{t('direction.short.positive')}</span></> }, { value: 'negative', label: t('direction.negative'), text: <><span aria-hidden>−</span> <span className="font-normal">{t('direction.short.negative')}</span></> }]} />
              </Field>
            </div>
            {c.kind === 'qualitative' && <RangeField p={p} value={c.range} ranges={ranges} onChange={(range) => update((q) => updateCriterion(q, j, { range }))} />}
            <Field label={t('editor.unit')} className="mt-2">
              <TextInput value={c.unit} placeholder={t('editor.unit.placeholder')} className="!h-9"
                onChange={(e) => { const v = e.target.value; update((q) => updateCriterion(q, j, { unit: v }), `unit-${j}`); }} />
            </Field>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function MatrixGrid({ p, update, errors, needed }: { p: Problem; update: Update; errors: CellError[]; needed: boolean }) {
  const { t } = useTranslation();
  const { lang, dir } = useSettings();
  const names = useDefaultNames();
  const ref = useRef<HTMLTableElement>(null);
  const range = useRangeText();
  const errAt = new Map(errors.map((e) => [`${e.row}:${e.col}`, e]));
  // columns whose AHP priorities come from pairwise comparisons or sub-criteria: the matrix is not read there
  const source = p.criteria.map((_, j) => columnSource(p, j));
  const fromAhp = p.criteria.filter((_, j) => source[j] !== 'values').map((c) => (lang === 'fa' ? `«${c.name}»` : `“${c.name}”`));
  const and = lang === 'fa' ? ' و ' : ' and ';
  const list = fromAhp.length > 1 ? `${fromAhp.slice(0, -1).join(lang === 'fa' ? '، ' : ', ')}${and}${fromAhp.at(-1)}` : fromAhp[0] ?? '';

  const focusCell = (r: number, c: number) => {
    const el = ref.current?.querySelector<HTMLElement>(`[data-r="${r}"][data-c="${c}"]`);
    if (el) { el.focus(); if (el instanceof HTMLInputElement) el.select(); }
  };
  const onKeyDown = (e: KeyboardEvent<HTMLElement>, r: number, c: number) => {
    const el = e.currentTarget;
    const isInput = el instanceof HTMLInputElement;
    const atStart = isInput && el.selectionStart === 0 && el.selectionEnd === 0;
    const atEnd = isInput && el.selectionStart === el.value.length;
    const fwd = dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    const back = dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
    if (e.key === 'Enter' || (isInput && e.key === 'ArrowDown')) { e.preventDefault(); focusCell(r + (e.shiftKey ? -1 : 1), c); }
    else if (isInput && e.key === 'ArrowUp') { e.preventDefault(); focusCell(r - 1, c); }
    else if (e.key === fwd && (!isInput || atEnd)) { e.preventDefault(); focusCell(r, c + 1); }
    else if (e.key === back && (!isInput || atStart)) { e.preventDefault(); focusCell(r, c - 1); }
  };
  const onPaste = (e: ClipboardEvent<HTMLElement>, r: number, c: number) => {
    const text = e.clipboardData.getData('text/plain');
    if (!/[\t\n]/.test(text.replace(/\n$/, ''))) return;
    e.preventDefault();
    update((q) => pasteBlock(q, r, c, text, toScaleLabel, names));
  };

  return (
    <Card title={t('editor.matrix')}>
      {!needed && <p className="mb-3 rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900">{t('editor.matrix.notNeeded')}</p>}
      {needed && fromAhp.length > 0 && <p className="mb-3 rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900">{t('editor.matrix.someFromAhp', { names: list, count: fromAhp.length })}</p>}
      <p className="mb-3 text-sm leading-6 text-stone-600">{t('editor.matrix.help')}</p>
      <div className="-mx-4 overflow-x-auto sm:mx-0 sm:rounded-xl sm:border sm:border-stone-200">
        <table ref={ref} className="w-full border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th className="sticky start-0 z-10 border-b border-stone-200 bg-stone-100 px-3 py-2"><span className="sr-only">{t('alt')}</span></th>
              {p.criteria.map((c, j) => (
                <th key={j} scope="col" className="min-w-28 border-b border-stone-200 bg-stone-100 px-2 py-2 text-center align-bottom font-medium">
                  <div className="text-stone-800">{c.name || '—'}</div>
                  <div className="mt-1 flex flex-wrap items-center justify-center gap-1 text-[11px] font-normal text-stone-500">
                    <span className={cx('rounded-md px-1.5 py-0.5 font-medium ring-1 ring-inset',
                      c.direction === 'positive' ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : 'bg-rose-50 text-rose-800 ring-rose-200')}>
                      {c.direction === 'positive' ? '+' : '−'} {t(`direction.short.${c.direction}`)}
                    </span>
                    <span>{c.kind === 'qualitative' ? `${t('kind.qualitative')}${c.range ? ` · ${range.text(c.range)}` : ''}` : c.unit || t('kind.quantitative')}</span>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {p.alternatives.map((a, i) => (
              <tr key={i}>
                <th scope="row" className="sticky start-0 z-10 max-w-36 truncate border-b border-e border-stone-200 bg-surface px-3 py-1.5 text-start font-medium text-stone-800">{a || '—'}</th>
                {p.criteria.map((c, j) => {
                  const v = p.values[i]?.[j] ?? '';
                  const cellError = needed ? errAt.get(`${i}:${j}`) : undefined;
                  const err = cellError && t(cellError.code, c.range ? range.params(c.range) : {});
                  const label = t('editor.cell', { alt: a, crit: c.name });
                  const src = source[j]!;
                  return (
                    <td key={j} className="border-b border-stone-100 p-1">
                      {src !== 'values' ? (
                        <span aria-label={`${label}: ${t(src === 'sub' ? 'editor.matrix.fromSub' : 'editor.matrix.fromPairwise')}`} title={t('editor.matrix.fromAhp.title')}
                          className="flex h-9 min-w-20 items-center justify-center rounded-md border border-dashed border-stone-200 px-2 text-xs text-stone-500">
                          {t(src === 'sub' ? 'editor.matrix.fromSub' : 'editor.matrix.fromPairwise')}
                        </span>
                      ) : c.kind === 'qualitative' && !c.range ? (
                        <Select value={v} data-r={i} data-c={j} aria-label={label} aria-invalid={!!err} title={err}
                          className="!h-9 !px-2 text-sm" onKeyDown={(e) => onKeyDown(e, i, j)}
                          onChange={(e) => { const x = e.target.value; update((q) => setCell(q, i, j, x)); }}>
                          <option value="">{t('editor.cell.choose')}</option>
                          {SCALE_LABELS.map((s) => <option key={s} value={s}>{toLocaleDigits(String(c.direction === 'positive' ? DEFAULT_SCALE[s] : 10 - DEFAULT_SCALE[s]), lang)} · {t(`scale.${s}`)}</option>)}
                        </Select>
                      ) : (
                        <input value={v} data-r={i} data-c={j} inputMode="decimal" dir="ltr" autoComplete="off" aria-label={label} placeholder={c.range && range.text(c.range)} aria-invalid={!!err} title={err}
                          className={cx('h-9 w-full min-w-20 rounded-md border border-transparent bg-stone-50 px-2 text-center tabular-nums text-stone-900 placeholder:text-xs placeholder:text-stone-400 hover:border-stone-300 focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary/25',
                            'aria-[invalid=true]:border-rose-300 aria-[invalid=true]:bg-rose-50')}
                          onKeyDown={(e) => onKeyDown(e, i, j)} onPaste={(e) => onPaste(e, i, j)}
                          onChange={(e) => { const x = e.target.value; update((q) => setCell(q, i, j, x), `cell-${i}-${j}`); }} />
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export function DataPanel({ p, update, errors, needed }: { p: Problem; update: Update; errors: CellError[]; needed: boolean }) {
  return (
    <div className="space-y-4">
      {/* define what is compared first (criteria, then alternatives), then fill in the matrix they make */}
      <Criteria p={p} update={update} />
      <Alternatives p={p} update={update} />
      <MatrixGrid p={p} update={update} errors={errors} needed={needed} />
    </div>
  );
}
