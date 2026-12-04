/**
 * Worked examples transcribed from the textbook (T = Momeni, مباحث نوین تحقیق در عملیات, Ch.1).
 * Page numbers are the printed book pages. Values marked `book` are as printed (3-decimal rounding).
 * Known misprints are documented next to the value and in PLAN.md §A.4.
 */

/** Example 1-1 (T p.6): a graduate choosing one of 4 jobs by 5 criteria. */
export const ex1_1 = {
  criteria: [
    { id: 'C1', name: 'Income', kind: 'quantitative', direction: 'positive' },
    { id: 'C2', name: 'Social prestige', kind: 'qualitative', direction: 'positive' },
    { id: 'C3', name: 'Job difficulty', kind: 'qualitative', direction: 'negative' },
    { id: 'C4', name: 'Distance', kind: 'quantitative', direction: 'negative' },
    { id: 'C5', name: 'Job security', kind: 'qualitative', direction: 'positive' },
  ],
  alternatives: ['A1', 'A2', 'A3', 'A4'],
  // Table 1-2 (qualitative labels; M_H = "نسبتاً زیاد" relatively high)
  raw: [
    [15, 'H', 'M_H', 10, 'H'],
    [12, 'M', 'M', 3, 'VH'],
    [20, 'VH', 'H', 30, 'M'],
    [30, 'L', 'VH', 1, 'L'],
  ],
  // Table 1-3 (T p.9): quantified matrix; C3 becomes positive after conversion
  quantified: [
    [15, 7, 4, 10, 7],
    [12, 5, 5, 3, 9],
    [20, 9, 3, 30, 5],
    [30, 3, 1, 1, 3],
  ],
  directionsAfter: ['positive', 'positive', 'positive', 'negative', 'positive'],
} as const;

/** Example 1-2 (T p.10, Table 1-4): vector (norm) normalization of Table 1-3. */
export const ex1_2 = {
  norms: [40.853, 12.806, 7.141, 31.78, 12.806],
  normalized: [
    [0.367, 0.547, 0.56, 0.315, 0.547],
    [0.294, 0.39, 0.7, 0.094, 0.703],
    [0.49, 0.703, 0.42, 0.944, 0.39],
    [0.734, 0.234, 0.14, 0.031, 0.234],
  ],
};

/** Example 1-3 (T p.12, Table 1-5): linear normalization (C4 negative → min/a). */
export const ex1_3 = {
  normalized: [
    [0.5, 0.778, 0.8, 0.1, 0.778],
    [0.4, 0.556, 1, 0.333, 1],
    [0.667, 1, 0.6, 0.033, 0.556],
    [1, 0.333, 0.2, 1, 0.333],
  ],
};

/** Example 1-4 (T p.16–20): entropy weights of Table 1-3 (Table 1-7). */
export const ex1_4 = {
  colSums: [77, 24, 13, 44, 24],
  // p41 = 30/77 = 0.3896 → 0.390; book prints 0.389 (slip, PLAN E11)
  p11: 0.195, p21: 0.156, p31: 0.26, p41: 0.39,
  k: 0.721,
  E: [0.956, 0.947, 0.913, 0.625, 0.947],
  d: [0.044, 0.053, 0.087, 0.375, 0.053],
  sumD: 0.612,
  w: [0.072, 0.087, 0.142, 0.613, 0.087],
  lambda: [0.1, 0.2, 0.15, 0.3, 0.25],
  sumLambdaW: 0.251,
  // Table 1-12. Book prints w'_5 = .087; recomputation gives .086–.088 depending on rounding (see PLAN E10).
  wAdjusted: [0.028, 0.068, 0.084, 0.733, 0.087],
};

/** Example 1-5 (T p.21–24): SAW, 3 computer systems. C1 (cost) negative. */
export const ex1_5 = {
  quantified: [
    [30, 20, 5, 9, 3],
    [10, 30, 7, 5, 7],
    [20, 50, 9, 3, 9],
  ],
  directions: ['negative', 'positive', 'positive', 'positive', 'positive'],
  linear: [
    [0.333, 0.4, 0.556, 1, 0.333],
    [1, 0.6, 0.778, 0.556, 0.778],
    [0.5, 1, 1, 0.333, 1],
  ],
  entropyW: [0.239, 0.189, 0.076, 0.263, 0.234],
  scores: [0.538, 0.74, 0.706],
};

/** Example 1-6 (T p.25–30): TOPSIS, 3 cars, 4 criteria; C1 (cost) negative. Also Example 1-7 ELECTRE. */
export const ex1_6 = {
  matrix: [
    [5, 8, 13, 4],
    [4, 10, 9, 2],
    [8, 12, 6, 3],
  ],
  directions: ['negative', 'positive', 'positive', 'positive'],
  entropyP: [
    [0.294, 0.267, 0.464, 0.444],
    [0.235, 0.333, 0.321, 0.222],
    [0.471, 0.4, 0.214, 0.333],
  ],
  E: [0.96, 0.988, 0.956, 0.965],
  // Book prints d1 = 0.035 (misprint, PLAN E2); 1 − 0.960 = 0.040 and the printed w1 = 0.305 uses 0.040.
  d: [0.04, 0.012, 0.044, 0.035],
  w: [0.305, 0.092, 0.336, 0.267],
  normalized: [
    [0.488, 0.456, 0.769, 0.743],
    [0.39, 0.57, 0.532, 0.371],
    [0.781, 0.684, 0.355, 0.557],
  ],
  // TOPSIS (T p.27–30)
  V: [
    [0.149, 0.042, 0.258, 0.198],
    [0.119, 0.052, 0.179, 0.099],
    [0.238, 0.063, 0.119, 0.149],
  ],
  idealPos: [0.119, 0.063, 0.258, 0.198],
  idealNeg: [0.238, 0.042, 0.119, 0.099],
  dPos: [0.037, 0.127, 0.189],
  // book prints d3− = .055 and CL3 = .225; from its own V: √(.021² + .050²) = .054 → CL3 = .054/.243 = .222 (PLAN E14)
  dNeg: [0.192, 0.134, 0.054],
  CL: [0.838, 0.513, 0.222],
  topsisRanks: [1, 2, 3],
};

/** Example 1-7 (T p.34–39): ELECTRE on the data of Example 1-6 (same V). Sets use 1-based criteria. */
export const ex1_7 = {
  S: { '1,2': [3, 4], '1,3': [1, 3, 4], '2,3': [1, 3], '2,1': [1, 2], '3,1': [2], '3,2': [2, 4] } as Record<string, number[]>,
  D: { '1,2': [1, 2], '1,3': [2], '2,3': [2, 4], '2,1': [3, 4], '3,1': [1, 3, 4], '3,2': [1, 3] } as Record<string, number[]>,
  I: [[null, 0.603, 0.908], [0.397, null, 0.641], [0.092, 0.359, null]],
  NI: [[null, 0.303, 0.151], [1, null, 0.42], [1, 1, null]],
  Ibar: 0.5,
  NIbar: 0.646,
  H: [[null, 1, 1], [0, null, 1], [0, 0, null]],
  G: [[null, 1, 1], [0, null, 1], [0, 0, null]],
  F: [[null, 1, 1], [0, null, 1], [0, 0, null]],
  ranks: [1, 2, 3],
};

/** Example 1-8 (T p.45–51): AHP, buying a machine. */
export const ex1_8 = {
  criteria: [
    [1, 2, 3, 6],
    [1 / 2, 1, 2, 3],
    [1 / 3, 1 / 2, 1, 5],
    [1 / 6, 1 / 3, 1 / 5, 1],
  ],
  criteriaNormalizedRow1: [0.5, 0.522, 0.484, 0.4],
  // w4 = mean(.083,.087,.032,.067) = .06725 → .067; book prints and uses .068 (PLAN E12)
  criteriaW: [0.477, 0.259, 0.198, 0.068],
  // book prints WSV3 = .836; its own CV3 = 4.172 = .826/.198 → typo for .826. Exact value .8265 is a
  // rounding tie (half-up gives .827), which shifts λmax/II/IR by ≤ .002 (PLAN E13)
  WSV: [1.997, 1.098, 0.826, 0.273],
  CV: [4.187, 4.239, 4.172, 4.015],
  lambdaMax: 4.153,
  II: 0.051,
  IR: 0.057,
  // alternatives R, G, E per criterion (T p.48–49)
  capacity: { matrix: [[1, 2, 3], [1 / 2, 1, 2], [1 / 3, 1 / 2, 1]], w: [0.539, 0.297, 0.164] },
  service: { matrix: [[1, 1 / 3, 1 / 4], [3, 1, 1 / 2], [4, 2, 1]], w: [0.123, 0.32, 0.557] },
  price: { matrix: [[1, 1 / 7, 1 / 2], [7, 1, 4], [2, 1 / 4, 1]], w: [0.098, 0.715, 0.187] },
  process: { matrix: [[1, 1 / 2, 1 / 5], [2, 1, 1 / 3], [5, 3, 1]], w: [0.122, 0.23, 0.648] },
  final: [0.317, 0.382, 0.304],
};

/** Example 1-9 sub-tables (T p.53–55): weights + IR printed by the book. */
export const ex1_9 = {
  highSchool: {
    matrix: [[1, 5, 1, 4], [1 / 5, 1, 2, 2], [1, 1 / 2, 1, 2], [1 / 4, 1 / 2, 1 / 2, 1]],
    w: [0.447, 0.223, 0.231, 0.099],
    // Table 1-24 prints IR = .071, Table 1-29 prints .181; the matrix gives .181 (> .1, PLAN E18)
    IR: 0.181,
  },
  university: {
    matrix: [[1, 2, 5, 6], [1 / 2, 1, 2, 3], [1 / 5, 1 / 2, 1, 2], [1 / 6, 1 / 3, 1 / 2, 1]],
    w: [0.535, 0.253, 0.13, 0.079], IR: 0.0362,
  },
  mainCriteria: {
    // order: distance, cost of living, education, climate, quality of life
    matrix: [
      [1, 2, 2, 1 / 2, 1 / 3],
      [1 / 2, 1, 2, 1 / 4, 1 / 3],
      [1 / 2, 1 / 2, 1, 1 / 2, 1 / 4],
      [2, 4, 2, 1, 1],
      [3, 3, 4, 1, 1],
    ],
    w: [0.157, 0.108, 0.089, 0.299, 0.346], IR: 0.036,
  },
  // Tables 1-22 / 1-23: quantitative, negative criteria (book: invert, then normalize)
  distanceKm: [296, 2706, 868, 1508],
  distanceW: [0.6073, 0.0664, 0.2071, 0.1191],
  // cost of living as "percent above the cheapest city" (the cheapest gets 1)
  costPercent: [1.392, 4.418, 1, 3.207],
  costW: [0.31836, 0.10031, 0.44315, 0.13818],
  // Table 1-26; the book prints .236 for A, the column only sums to 1 with .263 (PLAN E16)
  climate: { matrix: [[1, 1 / 3, 2, 5], [3, 1, 4, 5], [1 / 2, 1 / 4, 1, 2], [1 / 5, 1 / 5, 1 / 2, 1]], w: [0.263, 0.529, 0.133, 0.0746] },
  // Table 1-27; the book prints 1/3 for B–C, the reciprocal of C–B = 8 is 1/8 (PLAN E17)
  transport: { matrix: [[1, 1, 1 / 7, 1 / 6], [1, 1, 1 / 8, 1 / 7], [7, 8, 1, 2], [6, 7, 1 / 2, 1]], w: [0.0642, 0.0598, 0.527, 0.349] },
  // Table 1-28
  facilities: { matrix: [[1, 1 / 2, 4, 5], [2, 1, 5, 6], [1 / 4, 1 / 5, 1, 2], [1 / 5, 1 / 6, 1 / 2, 1]], w: [0.324, 0.505, 0.104, 0.066] },
  // sub-criteria importances given directly (p.54): education = high school .4, university .6;
  // quality of life = transport .3, facilities .7
  education: { weights: [0.4, 0.6], combined: [0.499, 0.241, 0.17, 0.087] },
  quality: { weights: [0.3, 0.7], combined: [0.246, 0.371, 0.231, 0.151] },
  // Table 1-31 prints .388/.269/.223/.119 because it multiplies by the climate and education weights
  // swapped; with the weights of Table 1-30 the result is below and the ranking A > B > C > D holds (PLAN E19)
  final: [0.338, 0.33, 0.216, 0.116],
};

/**
 * Examples 1-12 / 1-13 (T p.65–72): two goods, purchase cost and transport cost.
 * AHP (Ex 1-12) gives a tie; ANP (Ex 1-13) with criteria weights that depend on the goods gives A.
 */
export const ex1_12 = {
  costs: [[1000, 200], [2000, 100]],
  ahp: [0.5, 0.5],
  critByAlt: [[5 / 6, 1 / 6], [20 / 21, 1 / 21]],
  altByCrit: [[2 / 3, 1 / 3], [1 / 3, 2 / 3]],
  // printed as W³ in the book; W³ itself has columns .880/.875 and .624/.638, so these are the limit
  // .878 / .122 / .626 / .374 rounded to 2 decimals (PLAN E20)
  W3: { criteria: [0.88, 0.12], alternatives: [0.63, 0.37] },
  limit: { criteria: [0.878, 0.122], alternatives: [0.626, 0.374] },
};

/** Example 1-10 (T p.58–59): group AHP, two decision makers, 3 criteria. */
export const ex1_10 = {
  expert1: [[1, 1 / 2, 1 / 4], [2, 1, 1 / 5], [4, 5, 1]],
  expert2: [[1, 1 / 4, 1 / 3], [4, 1, 1 / 5], [3, 5, 1]],
  // book prints x'13 = .288; √(1/4 · 1/3) = √(1/12) = .2887 → .289 (PLAN E15)
  combined: [[1, 0.354, 0.289], [2.828, 1, 0.2], [3.464, 5, 1]],
  // expert 1 twice as important: x'12 = ((1/2)² · 1/4)^(1/3) = .397
  weightedX12: 0.397,
};

/** Example 1-11 (T p.60–63): rank reversal in AHP and the revised AHP (Belton & Gear). Equal weights. */
export const ex1_11 = {
  matrix: [[1, 9, 8], [9, 1, 9], [1, 1, 1]],
  withCopy: [[1, 9, 8], [9, 1, 9], [1, 1, 1], [9, 1, 9]],
  ahp3: [0.45, 0.47, 0.08],
  ahp4: [0.37, 0.29, 0.06, 0.29],
  revised4: [2 / 3, 19 / 27, 1 / 9, 19 / 27],
};

/** Examples 1-14 … 1-16 (T p.73–77): ranks of 4 alternatives by SAW, TOPSIS, ELECTRE, AHP (Table 1-36). */
export const ex1_14 = {
  ranks: { saw: [1, 2, 3, 4], topsis: [2, 1, 3, 4], electre: [1, 2, 4, 3], ahp: [4, 1, 2, 3] },
  mean: [2, 1.5, 3, 3.5],
  // Table 1-37 (row beats column by majority = M)
  majority: [[null, 'X', 'M', 'M'], [ 'X', null, 'M', 'M'], ['X', 'X', null, 'M'], ['X', 'X', 'X', null]],
  C: [2, 2, 1, 0],
  R: [0, 0, 2, 3],
  copeland: [2, 2, -1, -3],
  // Poset (p.77): A1 and A2 incomparable, both above A3, A3 above A4
  posetEdges: [[0, 2], [1, 2], [2, 3]],
};
