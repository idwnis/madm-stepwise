import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import {
  add, cmp, div, formatQ, fromNumber, isZero, mul, neg, parseQ, q, sign, sub, toNumber,
  type Q,
} from '../rational'
import { addBM, bm, cmpBM, formatBM, mulBMQ, subBM } from '../bigm'

const eq = (a: Q, b: Q) => a.n === b.n && a.d === b.d

describe('q / reduction', () => {
  it('reduces and keeps d > 0', () => {
    expect(q(2, 4)).toEqual({ n: 1n, d: 2n })
    expect(q(1, -2)).toEqual({ n: -1n, d: 2n })
    expect(q(0, 5)).toEqual({ n: 0n, d: 1n })
  })
  it('throws on zero denominator', () => {
    expect(() => q(1, 0)).toThrow()
  })
})

describe('parseQ', () => {
  it('caps the digits of a typed number (200 per side of a fraction)', () => {
    const d200 = '9'.repeat(200)
    expect(parseQ(d200)).toEqual(q(10n ** 200n - 1n))
    expect(parseQ('0.' + '1'.repeat(199))).not.toBeNull()
    expect(parseQ('9'.repeat(201))).toBeNull()
    expect(parseQ('1.' + '0'.repeat(200))).toBeNull()
    expect(parseQ(`1/${'7'.repeat(201)}`)).toBeNull()
    expect(parseQ(`${d200}/${d200}`)).toEqual(q(1))
  })
  it('parses fractions, decimals and Persian/Arabic digits', () => {
    expect(parseQ('12')).toEqual(q(12))
    expect(parseQ('4/7')).toEqual(q(4, 7))
    expect(parseQ('-0.074')).toEqual(q(-37, 500))
    expect(parseQ('۱٫۵')).toEqual(q(3, 2))
    expect(parseQ('٣/٤')).toEqual(q(3, 4))
    expect(parseQ('۱۲')).toEqual(q(12))
  })
  it('returns null for unusable text', () => {
    expect(parseQ('')).toBeNull()
    expect(parseQ('1/0')).toBeNull()
    expect(parseQ('abc')).toBeNull()
  })
  it('caps the exponent at 30', () => {
    expect(parseQ('1e30')).toEqual(q(10n ** 30n))
    expect(parseQ('1e-30')).toEqual(q(1n, 10n ** 30n))
    expect(parseQ('1e31')).toBeNull()
    expect(parseQ('1e999999')).toBeNull()
    expect(parseQ('1e-999999')).toBeNull()
    expect(parseQ('1/1e999999')).toBeNull()
  })
})

describe('fromNumber', () => {
  it('is the exact decimal of toString()', () => {
    expect(fromNumber(0.1)).toEqual(q(1, 10))
    expect(fromNumber(-2.5)).toEqual(q(-5, 2))
    expect(fromNumber(1e-7)).toEqual(q(1, 10_000_000))
    expect(fromNumber(1.5e21)).toEqual(q(15n * 10n ** 20n))
  })
  it('throws on non-finite', () => {
    expect(() => fromNumber(NaN)).toThrow()
    expect(() => fromNumber(Infinity)).toThrow()
  })
})

describe('arithmetic', () => {
  it('basic ops', () => {
    expect(add(q(1, 2), q(1, 3))).toEqual(q(5, 6))
    expect(sub(q(1, 2), q(1, 2))).toEqual(q(0))
    expect(mul(q(2, 3), q(3, 4))).toEqual(q(1, 2))
    expect(div(q(1, 2), q(-1, 4))).toEqual(q(-2))
    expect(neg(q(1, 2))).toEqual(q(-1, 2))
    expect(cmp(q(1, 3), q(1, 2))).toBe(-1)
    expect(cmp(q(1, 2), q(2, 4))).toBe(0)
    expect(sign(q(-3, 7))).toBe(-1)
    expect(isZero(q(0, 9))).toBe(true)
    expect(toNumber(q(1, 4))).toBe(0.25)
  })
  it('division by zero throws', () => {
    expect(() => div(q(1), q(0))).toThrow()
  })
  const arb = fc
    .tuple(fc.integer({ min: -1000, max: 1000 }), fc.integer({ min: 1, max: 1000 }))
    .map(([n, d]) => q(n, d))
  it('add(sub(a,b),b) = a', () => {
    fc.assert(fc.property(arb, arb, (a, b) => eq(add(sub(a, b), b), a)))
  })
  it('div(mul(a,b),b) = a for b != 0', () => {
    fc.assert(
      fc.property(arb, arb.filter((b) => !isZero(b)), (a, b) => eq(div(mul(a, b), b), a)),
    )
  })
})

describe('formatQ', () => {
  it('integer, small fraction, else decimal', () => {
    expect(formatQ(q(5), 3)).toBe('5')
    expect(formatQ(q(4, 7), 3)).toBe('4/7')
    expect(formatQ(q(-4, 7), 3)).toBe('−4/7')
    expect(formatQ(q(1, 1000), 3)).toBe('1/1000')
    expect(formatQ(q(1, 1024), 3)).toBe('0.001')
    expect(formatQ(q(-1, 1024), 3)).toBe('−0.001')
    expect(formatQ(q(-1, 100000), 3)).toBe('0.000')
    expect(formatQ(q(2, 1009), 2)).toBe('0.00')
    expect(formatQ(q(1999, 1001), 2)).toBe('2.00')
  })
})

describe('Big-M', () => {
  it('compares m first, then a', () => {
    expect(cmpBM(bm(q(100)), bm(q(0), q(1)))).toBe(-1)
    expect(cmpBM(bm(q(1), q(1)), bm(q(2), q(1)))).toBe(-1)
    expect(cmpBM(bm(q(2)), bm(q(2)))).toBe(0)
  })
  it('arithmetic', () => {
    const x = bm(q(3), q(-2))
    expect(addBM(x, bm(q(1), q(2)))).toEqual(bm(q(4), q(0)))
    expect(subBM(x, x)).toEqual(bm(q(0), q(0)))
    expect(mulBMQ(x, q(1, 2))).toEqual(bm(q(3, 2), q(-1)))
  })
  it('formats', () => {
    expect(formatBM(bm(q(3), q(-2)), 3)).toBe('3 − 2M')
    expect(formatBM(bm(q(3), q(2)), 3)).toBe('3 + 2M')
    expect(formatBM(bm(q(0), q(1)), 3)).toBe('M')
    expect(formatBM(bm(q(0), q(-1)), 3)).toBe('−M')
    expect(formatBM(bm(q(0), q(3, 2)), 3)).toBe('(3/2)M')
    expect(formatBM(bm(q(0), q(-3, 2)), 3)).toBe('−(3/2)M')
    expect(formatBM(bm(q(1), q(-3, 2)), 3)).toBe('1 − (3/2)M')
    expect(formatBM(bm(q(-4, 7)), 3)).toBe('−4/7')
    expect(formatBM(bm(q(0)), 3)).toBe('0')
  })
})
