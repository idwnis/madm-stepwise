import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileDown, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { makeFile, reportOf, type Source } from '../../export/build';
import { fileName } from '../../export/doc';
import { useSettings } from '../settings';
import { Button, Field, Segmented, TextInput, cx } from '../components/ui';
import { Modal } from './Modal';
import { printDoc } from './print';
import { saveAs } from './save';

export type Format = 'pdf' | 'docx' | 'xlsx';
const FORMATS = [{ id: 'pdf', icon: Printer }, { id: 'docx', icon: FileText }, { id: 'xlsx', icon: FileSpreadsheet }] as const;

const AUTHOR = 'report-author';
const storedAuthor = () => { try { return localStorage.getItem(AUTHOR) ?? ''; } catch { return ''; } };

export function ExportDialog({ source, onClose, onDone }: { source: Source; onClose: () => void; onDone: (message: string) => void }) {
  const { t } = useTranslation();
  const { lang, shown, rounded, opts } = useSettings();
  const [format, setFormat] = useState<Format>('pdf');
  const [detail, setDetail] = useState<'summary' | 'full'>('full');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState(storedAuthor);
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');

  const make = async () => {
    setState('busy');
    try { localStorage.setItem(AUTHOR, author.trim()); } catch { /* not remembered */ }
    // let “creating…” paint: the robustness check and the file writers keep the browser busy for a moment
    await new Promise((r) => { setTimeout(r, 30); });
    try {
      const c = { t, lang, shown, rounded };
      const doc = reportOf(source, c, opts, { detail, title, author });
      if (!doc) throw new Error('no result');
      if (format === 'pdf') { onClose(); await printDoc(doc); return; }
      const name = fileName(doc.title, format);
      saveAs(await makeFile(doc, source, c, format), name);
      onDone(t('export.done', { name }));
      onClose();
    } catch (e) { console.error(e); setState('failed'); }
  };

  return (
    <Modal title={t('export.title')} onClose={onClose} footer={(
      <>
        <p className="min-w-0 flex-1 basis-48 text-xs leading-5 text-stone-500">{t(format === 'pdf' ? 'export.pdfHint' : 'export.private')}</p>
        <Button variant="primary" onClick={() => void make()} disabled={state === 'busy'}><FileDown size={16} />{t(state === 'busy' ? 'export.making' : 'export.make')}</Button>
      </>
    )}>
      <div className="space-y-5">
        <div role="radiogroup" aria-label={t('export.format')} className="grid grid-cols-3 gap-2.5">
          {FORMATS.map(({ id, icon: Icon }) => (
            <button key={id} type="button" role="radio" aria-checked={format === id} onClick={() => setFormat(id)}
              className={cx('flex flex-col items-start gap-1 rounded-2xl border p-3 text-start outline-none transition-colors focus-visible:ring-4 focus-visible:ring-ring/20',
                format === id ? 'border-primary bg-primary-soft/60 ring-1 ring-primary' : 'border-border bg-card hover:border-stone-400')}>
              <Icon size={20} className={format === id ? 'text-primary' : 'text-stone-500'} aria-hidden />
              <span className="mt-1 text-sm font-semibold text-title" dir="ltr">{t(`export.format.${id}`)}</span>
              <span className="text-xs leading-5 text-stone-600">{t(`export.format.${id}.desc`)}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-medium text-title/80">{t('export.detail')}</span>
          <Segmented label={t('export.detail')} size="sm" value={detail} onChange={setDetail} options={(['full', 'summary'] as const).map((v) => ({ value: v, text: t(`export.detail.${v}`) }))} />
        </div>
        <Field label={t('export.name')}><TextInput value={title} maxLength={120} placeholder={t('export.name.placeholder')} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label={t('export.author')} hint={t('export.author.hint')}><TextInput value={author} maxLength={80} onChange={(e) => setAuthor(e.target.value)} /></Field>
        {state === 'failed' && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-900">{t('export.failed')}</p>}
      </div>
    </Modal>
  );
}
