/**
 * The report as plain data: what it says, not how it looks. Built once from a problem and its run
 * (madm.ts, modm.ts) and drawn by DocView (screen and print), docx.ts (Word) and workbook.ts (Excel).
 */
import type { TFunction } from 'i18next';
import type { HighlightTag } from '../engine/core/types';
import type { Lang } from '../i18n';

/** What the builders need from the app: its language and how numbers are shown. */
export interface Ctx { t: TFunction; lang: Lang; shown: number; rounded: boolean }

export type Tag = HighlightTag | 'pivot';

export interface Cell {
  /** ready to show: names, digits and signs in the report's language */
  text: string;
  /** the number behind the text, for Excel */
  value?: number;
  tags?: Tag[];
  strong?: boolean;
  muted?: boolean;
}

export type Block =
  | { type: 'h'; text: string; no?: string; level: 1 | 2 | 3 }
  | { type: 'p'; text: string; tone?: 'lead' | 'muted' | 'note' }
  | { type: 'list'; items: string[] }
  /** `first`: how many leading columns name the row. `rules`: rows that start a new part of the table. */
  | { type: 'table'; caption?: string; head: Cell[]; rows: Cell[][]; first: number; ltr?: boolean; rules?: number[]; legend?: { tag: Tag; text: string }[] }
  /** `share` is the bar's length, 0 to 1 */
  | { type: 'bars'; head: [string, string]; items: { label: string; text: string; value: number; share: number }[] }
  | { type: 'formula'; latex: string[]; label?: string }
  | { type: 'image'; svg: string; width: number; height: number; alt: string; notes: string[] };

export interface DocSection { id: string; title: string; part: 'main' | 'steps'; blocks: Block[] }

export interface ReportDoc {
  lang: Lang;
  /** heading of the document and default file name */
  title: string;
  author: string;
  date: string;
  /** the answer, set apart at the top */
  verdict: { label: string; title: string; facts: string; text: string };
  sections: DocSection[];
  /** heading above the step sections */
  stepsTitle: string;
  footer: string;
}

export interface ReportOptions { detail: 'summary' | 'full'; title?: string; author?: string }

/** Tables wider than this need a landscape page. */
const WIDE = 11;
export const isWide = (sections: DocSection[]) => sections.some((s) => s.blocks.some((b) => b.type === 'table' && b.head.length > WIDE));

export const plainCell = (text: string, more: Omit<Cell, 'text'> = {}): Cell => ({ text, ...more });

export const today = (lang: Lang) => new Date().toLocaleDateString(lang === 'fa' ? 'fa-IR' : 'en-GB', { year: 'numeric', month: 'long', day: 'numeric' });

/** The colours of the brand kit, as they are used on paper. */
export const INK = {
  ink: '14213D', navy: '26396B', gold: 'B08D57', oxblood: '7A1F2B', paper: 'F4EFE6', wash: 'FAF7F1', line: 'DED6C7', muted: '5E6675', soft: 'E8ECF5', grey: '9AA3B2',
} as const;

/** Fill of a highlighted cell; `tie` and `zero` are drawn another way. */
export const TAG_FILL: Partial<Record<Tag, string>> = {
  chosen: 'CDEFD9', pivot: 'CDEFD9', ideal: 'D5EAF8', antiIdeal: 'F9DEDC', max: 'FAEBC8', min: 'EDE5F8', changed: 'E3E9F6',
};

/** A name made safe as a file name; Persian letters stay. */
export const fileName = (title: string, ext: string) => `${title.replace(/[\\/:*?"<>|\u0000-\u001f\u200e\u200f\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'tasmim'}.${ext}`;
