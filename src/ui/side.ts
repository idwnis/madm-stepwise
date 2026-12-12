/** Which side of the app is shown, MADM or MODM: kept in the URL hash (`#modm/<tab>`) and in localStorage `side`. */
import type { Problem } from '../problem/model';
import type { ModmProblem } from '../problem/modm/model';

export type Side = 'madm' | 'modm';

const MADM_TABS = ['data', 'weights', 'methods', 'solution'];

/** The side the hash names, or null when it names neither (empty, #glossary, #quiz). */
export function sideFromHash(hash = location.hash): Side | null {
  const h = hash.replace(/^#/, '');
  if (h === 'modm' || h.startsWith('modm/')) return 'modm';
  if (h === 'madm' || MADM_TABS.includes(h)) return 'madm';
  return null;
}

export function storedSide(): Side {
  try { return localStorage.getItem('side') === 'modm' ? 'modm' : 'madm'; } catch { return 'madm'; }
}

/** A problem handed to one editor from outside it (a share link, or a file opened on the other side). */
export interface Incoming<P> { problem: P; message: string; seq: number }

/** Called by an editor that opened a problem belonging to the other side. */
export type OpenElsewhere = (problem: Problem | ModmProblem, message: string) => void;
