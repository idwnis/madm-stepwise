import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, FileDown, FileSpreadsheet, FileUp } from 'lucide-react';
import { DropdownMenu, DropdownMenuItem, DropdownMenuTrigger } from '@/components/tailgrids/dropdown';
import { useSettings } from '../settings';
import { Button } from '../components/ui';
import { fileName } from '../../export/doc';
import { saveAs } from './save';

export function ExcelMenu({ side, onFile, onError }: { side: 'madm' | 'modm'; onFile: (f: File | undefined) => void; onError: (m: string) => void }) {
  const { t } = useTranslation();
  const { lang } = useSettings();
  const input = useRef<HTMLInputElement>(null);
  const download = async () => {
    try {
      const { templateBook } = await import('../../export/template');
      saveAs(templateBook(side, { t, lang }), fileName(t(side === 'madm' ? 'import.templateName' : 'import.templateNameModm'), 'xlsx'));
    } catch { onError(t('export.failed')); }
  };
  const items = [
    { id: 'template', icon: FileDown, title: t('import.template'), text: t('import.template.desc') },
    { id: 'open', icon: FileUp, title: t('import.open'), text: t('import.open.desc') },
  ];
  return (
    <>
      <DropdownMenuTrigger>
        <Button size="sm" variant="secondary" className="gap-1.5">
          <FileSpreadsheet size={16} />
          <span>{t('import.trigger')}</span>
          <ChevronDown size={14} className="text-muted-foreground" />
        </Button>
        <DropdownMenu placement="bottom start" onAction={(k) => { if (k === 'open') input.current?.click(); else void download(); }} aria-label={t('import.trigger')}
          className="w-[min(20rem,calc(100vw-2rem))] border border-border p-1.5 shadow-pop">
          {items.map(({ id, icon: Icon, title, text }) => (
            <DropdownMenuItem key={id} id={id} textValue={title} className="items-start gap-3 rounded-lg px-2.5 py-2.5">
              <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary" aria-hidden><Icon size={16} /></span>
              <span className="min-w-0 flex-1"><span className="block font-medium text-title">{title}</span><span className="mt-0.5 block text-xs text-muted-foreground">{text}</span></span>
            </DropdownMenuItem>
          ))}
        </DropdownMenu>
      </DropdownMenuTrigger>
      <input ref={input} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" tabIndex={-1} aria-hidden data-testid="excel-input"
        onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
    </>
  );
}
