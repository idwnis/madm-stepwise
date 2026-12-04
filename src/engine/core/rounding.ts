import type { EngineOptions, Rounding } from './types';

export type Rounder = (x: number) => number;

/**
 * Rounding half away from zero at `decimals`. `toPrecision(15)` first removes binary noise,
 * so 1.0005 rounds to 1.001 (as a human would) instead of 1.000.
 */
export function makeRounder(r: Rounding): Rounder {
  if (r.mode === 'precise') return (x) => x;
  const f = 10 ** r.decimals;
  return (x) => {
    if (!Number.isFinite(x)) return x;
    const scaled = Number((Math.abs(x) * f).toPrecision(15));
    const y = (Math.sign(x) * Math.round(scaled)) / f;
    return y === 0 ? 0 : y; // normalise -0
  };
}

/** Decimals for writing numbers into substitutions. */
export function displayDecimals(o: EngineOptions): number {
  return o.rounding.mode === 'rounded' ? o.rounding.decimals : (o.displayDecimals ?? 4);
}
