/** From a solved problem to a file: one report document, written as Word or Excel. Loaded when a report is asked for. */
import type { EngineOptions } from '../engine/core/types';
import type { Problem } from '../problem/model';
import type { ModmProblem } from '../problem/modm/model';
import type { ModmRun } from '../problem/modm/run';
import type { RunResult } from '../problem/run';
import regular from '../assets/fonts/Vazirmatn-Regular.ttf?url';
import bold from '../assets/fonts/Vazirmatn-Bold.ttf?url';
import type { Ctx, ReportDoc, ReportOptions } from './doc';
import { reportDocx } from './docx';
import { madmReport, robustness } from './madm';
import { modmReport } from './modm';
import { SVG_FONT } from './svg';
import { inputSheets } from './template';
import { reportWorkbook } from './workbook';

export type Source = { side: 'madm'; problem: Problem; run: RunResult } | { side: 'modm'; problem: ModmProblem; run: ModmRun };

export const reportOf = (s: Source, c: Ctx, opts: EngineOptions, o: ReportOptions): ReportDoc | null =>
  (s.side === 'modm' ? modmReport(s.problem, s.run, c, o) : s.run.results.length ? madmReport(s.problem, s.run, c, { ...o, robust: robustness(s.problem, s.run, opts) }) : null);

const bytes = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
};

/** Every drawing of the report as a PNG at three times its size. The font goes into the SVG: a picture cannot use the page's. */
async function pictures(doc: ReportDoc, fonts: { regular: Uint8Array; bold: Uint8Array }): Promise<Map<string, Uint8Array>> {
  const images = doc.sections.flatMap((s) => s.blocks).filter((b) => b.type === 'image');
  const out = new Map<string, Uint8Array>();
  if (!images.length) return out;
  const rule = (font: Uint8Array, weight: number) => {
    let raw = '';
    for (let i = 0; i < font.length; i += 0x8000) raw += String.fromCharCode(...font.subarray(i, i + 0x8000));
    return `@font-face{font-family:${SVG_FONT};font-weight:${weight};src:url(data:font/ttf;base64,${btoa(raw)})}`;
  };
  const face = `<style>${rule(fonts.regular, 400)}${rule(fonts.bold, 700)}</style>`;
  for (const b of images) {
    const url = URL.createObjectURL(new Blob([b.svg.replace(/^(<svg[^>]*>)/, `$1${face}`)], { type: 'image/svg+xml' }));
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = b.width * 3; canvas.height = b.height * 3;
      const g = canvas.getContext('2d')!;
      g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height);
      g.drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((done) => { canvas.toBlob(done, 'image/png'); });
      if (blob) out.set(b.svg, new Uint8Array(await blob.arrayBuffer()));
    } finally { URL.revokeObjectURL(url); }
  }
  return out;
}

export async function makeFile(doc: ReportDoc, s: Source, c: Ctx, format: 'docx' | 'xlsx'): Promise<Uint8Array> {
  const fonts = { regular: await bytes(regular), bold: await bytes(bold) };
  const png = await pictures(doc, fonts);
  return format === 'docx'
    ? reportDocx(doc, { fonts, png })
    : reportWorkbook(doc, inputSheets(s.problem, c), png, c.shown, { summary: c.t('export.sheet.summary'), formulas: c.t('export.formulasElsewhere') });
}
