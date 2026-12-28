import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { en } from './en';
import { fa } from './fa';
import { hasKey } from './index';
import type { Outcome, Step } from '../engine/core/types';
import { ex1_1, ex1_5, ex1_6, ex1_8 } from '../engine/__fixtures__/textbook';
import { quantify } from '../engine/preprocess/qualitative';
import { normalize } from '../engine/preprocess/normalize';
import { entropyWeights } from '../engine/weights/entropy';
import { ahpWeights, ahpConsistency } from '../engine/weights/ahp';
import { leastSquaresWeights } from '../engine/weights/leastSquares';
import { linmap } from '../engine/weights/linmap';
import { saw } from '../engine/rank/saw';
import { topsis } from '../engine/rank/topsis';
import { electre } from '../engine/rank/electre';
import { ahpRank } from '../engine/rank/ahp';
import { compareRankings } from '../engine/rank/compare';
import type { Criterion, Direction } from '../engine/core/types';

const P = { rounding: { mode: 'precise' as const } };
const m = (x: readonly (readonly number[])[]) => x.map((r) => [...r]);
const DYNAMIC = /^(pair\.\d+\.\d+|n\.\d+|sub\.\d+\.\d+)$/;

function collect(o: Outcome<unknown>, keys: Set<string>) {
  o.issues.forEach((i) => keys.add(i.code));
  const walk = (s: Step) => {
    keys.add(s.titleKey);
    keys.add(s.explanation.key);
    s.notes?.forEach((n) => keys.add(n.key));
    s.tables?.forEach((tb) => {
      keys.add(tb.titleKey);
      [...tb.rowLabels, ...tb.colLabels].forEach((l) => l.kind === 'key' && !DYNAMIC.test(l.key) && keys.add(l.key));
      tb.values.flat().forEach((v) => typeof v === 'string' && !/^[+-]inf$/.test(v) && keys.add(v.includes('.') ? v : `scale.${v}`));
    });
    s.children?.forEach(walk);
  };
  o.steps.forEach(walk);
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((f: string) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f.startsWith('__') ? [] : sourceFiles(p);
    return p.endsWith('.ts') && !p.endsWith('.test.ts') ? [p] : [];
  });
}

describe('i18n coverage', () => {
  it('hasKey needs the key in both languages', () => {
    const k = 'modm.tab.model';
    expect(hasKey(k)).toBe(true);
    expect(hasKey('no.such.key')).toBe(false);
    const saved = (fa as Record<string, string>)[k]!;
    delete (fa as Record<string, string>)[k];
    try { expect(hasKey(k)).toBe(false); } finally { (fa as Record<string, string>)[k] = saved; }
  });

  it('fa and en have exactly the same keys and no empty strings', () => {
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
    for (const [k, v] of [...Object.entries(en), ...Object.entries(fa)]) expect(v.trim(), k).not.toBe('');
  });

  it('every literal key in the engine source has a translation', () => {
    const missing: string[] = [];
    const re = /(?:titleKey: |key: |keyLabel\(|err\(|warn\(|e\(|code: |\? |' : |section\()'([a-zA-Z]+\.[a-zA-Z0-9_.]+)'/g;
    for (const file of [...sourceFiles(join(import.meta.dirname, '../engine')), ...sourceFiles(join(import.meta.dirname, '../problem'))]) {
      for (const match of readFileSync(file, 'utf8').matchAll(re)) if (!(match[1]! in en)) missing.push(`${match[1]} (${file.split('/src/')[1]})`);
    }
    expect(missing).toEqual([]);
  });

  it('every literal key in the MODM editor UI has a translation', () => {
    const dir = join(import.meta.dirname, '../ui/modm');
    const files = readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f)).map((f) => join(dir, f));
    const missing: string[] = [];
    let found = 0;
    for (const file of files) {
      for (const match of readFileSync(file, 'utf8').matchAll(/\bt\('([a-zA-Z]+\.[a-zA-Z0-9_.]+)'/g)) {
        found += 1;
        if (!(match[1]! in en)) missing.push(`${match[1]} (${file.split('/src/')[1]})`);
      }
    }
    expect(missing).toEqual([]);
    expect(found).toBeGreaterThan(30);
  });

  it('every key produced while solving the textbook examples (and error cases) has a translation', () => {
    const keys = new Set<string>();
    const ex16 = { matrix: m(ex1_6.matrix), directions: ex1_6.directions as unknown as Direction[], weights: [...ex1_6.w] };
    collect(quantify({ criteria: ex1_1.criteria as unknown as Criterion[], raw: ex1_1.raw as unknown as (string | number)[][] }, P), keys);
    collect(quantify({ criteria: [{ id: 'a', name: 'a', kind: 'quantitative', direction: 'positive' }], raw: [[1], [2]] }, P), keys);
    for (const x of [30, 200, 'H']) collect(quantify({ criteria: [{ id: 'a', name: 'a', kind: 'qualitative', direction: 'negative', range: { min: 1, max: 100 } }], raw: [[x]] }, P), keys);
    for (const kind of ['vector', 'linear', 'minmax', 'none'] as const) collect(normalize({ matrix: m(ex1_1.quantified), directions: ['positive', 'positive', 'positive', 'negative', 'positive'], kind }, P), keys);
    collect(normalize({ matrix: [[1, 2], [3, 4]], directions: ['negative', 'negative'], kind: 'linear' }, P), keys);
    collect(normalize({ matrix: [[1, 2], [3, 4]], directions: ['negative', 'positive'], kind: 'linear', negativeFormula: 'oneMinusAOverMax' }, P), keys);
    collect(normalize({ matrix: [[1, 2], [1, 4]], directions: ['positive', 'positive'], kind: 'minmax' }, P), keys);
    collect(entropyWeights({ matrix: [[0, 7, 4], [3, 5, 5], [5, 9, 3]], lambda: [0.2, 0.3, 0.5] }, P), keys);
    collect(ahpWeights({ matrix: m(ex1_8.criteria), method: 'approximate' }, P), keys);
    collect(ahpWeights({ matrix: m(ex1_8.criteria), method: 'eigenvector' }, P), keys);
    collect(ahpConsistency({ matrix: m(ex1_8.criteria), w: [...ex1_8.criteriaW] }, P), keys);
    collect(ahpConsistency({ matrix: [[1, 9, 1 / 9], [1 / 9, 1, 9], [9, 1 / 9, 1]], w: [1 / 3, 1 / 3, 1 / 3] }, P), keys);
    collect(ahpConsistency({ matrix: [[1, 2], [0.5, 1]], w: [2 / 3, 1 / 3] }, P), keys);
    collect(leastSquaresWeights({ matrix: m(ex1_8.criteria) }, P), keys);
    collect(saw({ matrix: m(ex1_5.quantified), directions: ex1_5.directions as unknown as Direction[], weights: [2, 2, 2, 2, 2] }, P), keys);
    collect(saw({ ...ex16, normalization: 'vector' }, P), keys);
    collect(saw({ matrix: [[1, 1], [1, 1]], directions: ['positive', 'positive'], weights: [0.5, 0.5] }, P), keys);
    collect(topsis(ex16, P), keys);
    collect(electre(ex16, P), keys);
    collect(ahpRank({ criteria: { pairwise: m(ex1_8.criteria) }, alternatives: [ex1_8.capacity, ex1_8.service, ex1_8.price, ex1_8.process].map((x) => ({ pairwise: m(x.matrix) })), method: 'approximate' }, P), keys);
    collect(ahpRank({ criteria: { weights: [0.5, 0.5] }, alternatives: [{ values: [1, 2], direction: 'negative' }, { values: [2, 1], direction: 'positive' }], method: 'approximate' }, P), keys);
    collect(linmap({ matrix: [[8, 2], [6, 4], [4, 6]], preferences: [[0, 1], [1, 2]] }, P), keys);
    collect(linmap({ matrix: [[1], [2], [3]], preferences: [[0, 1], [2, 1], [0, 2]], normalization: 'none' }, P), keys);
    collect(linmap({ matrix: [[1, 2], [2, 1]], preferences: [[0, 1], [1, 0]] }, P), keys);
    const a = topsis(ex16, P), b = electre(ex16, P);
    if (a.ok && b.ok) {
      keys.add(compareRankings([{ method: 'topsis', ranking: a.value.ranking }, { method: 'electre', ranking: b.value.ranking }]).step.explanation.key);
      keys.add(compareRankings([{ method: 'topsis', ranking: a.value.ranking }, { method: 'topsis', ranking: a.value.ranking }]).step.explanation.key);
    }
    const missing = [...keys].filter((k) => !(k in en));
    expect(missing).toEqual([]);
    expect(keys.size).toBeGreaterThan(120);
  });
});

describe('solution texts', () => {
  it('every section the runner can produce has a "why" text and every method a conclusion', async () => {
    const { SAMPLES } = await import('../samples');
    const { runProblem } = await import('../problem/run');
    const titles = new Set<string>(), methods = new Set<string>();
    for (const s of SAMPLES) {
      const base = s.problem('en');
      const variants = [base, { ...base, methods: [] as never[], normalization: 'vector' as const },
        { ...base, weights: { ...base.weights, kind: 'linmap' as const, preferences: [[0, 1]] as [number, number][] } },
        { ...base, weights: { ...base.weights, kind: 'leastSquares' as const } }];
      for (const p of variants) {
        const r = runProblem(p, P);
        r.sections.forEach((x) => titles.add(x.titleKey));
        r.results.forEach((x) => methods.add(x.method));
      }
    }
    const missing = [...[...titles].map((k) => `why.${k}`), ...[...methods].map((m) => `conclusion.${m}`)].filter((k) => !(k in en));
    expect(missing).toEqual([]);
    expect(titles.size).toBeGreaterThanOrEqual(10);
  });
});
