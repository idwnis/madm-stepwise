/** Opening a file in an editor: a problem saved by the app (.json) or a filled Excel template (.xlsx). */
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { ImportResult } from '../../export/importSheet';
import { blankProblem, type Problem } from '../../problem/model';
import { emptyModm, type ModmProblem } from '../../problem/modm/model';
import { fromJSON } from '../../problem/share';
import { toLocaleDigits } from '../../i18n';
import { useSettings } from '../settings';
import { Button } from '../components/ui';
import { Modal } from './Modal';

const SHOWN = 8;

function ImportErrors({ result, onClose }: { result: Extract<ImportResult, { ok: false }>; onClose: () => void }) {
  const { t } = useTranslation();
  const { lang } = useSettings();
  const inCells = result.errors.some((e) => e.cell);
  const more = result.errors.length - SHOWN;
  return (
    <Modal title={t('import.failed.title')} onClose={onClose} footer={<Button variant="primary" className="ms-auto" onClick={onClose}>{t('export.close')}</Button>}>
      <p className="text-sm leading-7 text-stone-700">{t(inCells ? 'import.failed.help' : 'import.failed.helpFile', { sheet: result.sheet })}</p>
      <ul className="mt-3 divide-y divide-stone-200 rounded-xl border border-stone-200">
        {result.errors.slice(0, SHOWN).map((e, i) => (
          <li key={i} className="flex items-baseline gap-3 px-3.5 py-2.5 text-sm leading-6 text-stone-800">
            {e.cell && <bdi dir="ltr" className="shrink-0 rounded-md bg-rose-50 px-2 py-0.5 font-latin text-xs font-semibold text-rose-800 ring-1 ring-inset ring-rose-200" aria-label={t('import.cell', { cell: e.cell })}>{e.cell}</bdi>}
            <span>{t(e.code, e.code === 'import.err.outOfRange' ? Object.fromEntries(Object.entries(e.params ?? {}).map(([k, v]) => [k, toLocaleDigits(v, lang)])) : e.params ?? {})}</span>
          </li>
        ))}
      </ul>
      {more > 0 && <p className="mt-2 text-sm text-stone-600">{t('import.more', { n: toLocaleDigits(String(more), lang) })}</p>}
    </Modal>
  );
}

/** `current`: the open problem; its method settings are kept when a sheet (which has none) replaces it. */
export function useImport(current: { madm?: Problem; modm?: ModmProblem }, onProblem: (p: Problem | ModmProblem, message: string) => void, toast: (m: string) => void): { openFile: (f: File | undefined) => void; errors: ReactNode } {
  const { t } = useTranslation();
  const [failed, setFailed] = useState<Extract<ImportResult, { ok: false }> | null>(null);
  const read = async (file: File) => {
    const message = t('editor.loaded', { title: file.name });
    const bytes = new Uint8Array(await file.arrayBuffer());
    // an Excel file is a zip ("PK"), or in its old form an OLE file (D0 CF)
    const excel = /\.xls[xmb]?$/i.test(file.name) || (bytes[0] === 0x50 && bytes[1] === 0x4b) || (bytes[0] === 0xd0 && bytes[1] === 0xcf);
    if (!excel) {
      const q = fromJSON(new TextDecoder().decode(bytes));
      if (q) onProblem(q, message); else toast(t('share.badFile'));
      return;
    }
    const { readProblem } = await import('../../export/importSheet');
    const r = readProblem(bytes, { madm: current.madm ?? blankProblem({ alt: () => '', crit: () => '' }), modm: current.modm ?? emptyModm() });
    if (r.ok) onProblem(r.problem, message); else setFailed(r);
  };
  return {
    openFile: (f) => { if (f) read(f).catch(() => toast(t('share.badFile'))); },
    errors: failed && <ImportErrors result={failed} onClose={() => setFailed(null)} />,
  };
}
