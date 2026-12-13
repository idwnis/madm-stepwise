import { describe, expect, it } from 'vitest'
import * as fixtures from '../__fixtures__/ch2'
import { en } from '../../../i18n/en'
import { fa } from '../../../i18n/fa'

// Every labelled note a fixture names (spec §5.5) must exist in both languages.
describe('chapter 2 fixture notes', () => {
  const keys = new Set<string>()
  for (const f of Object.values(fixtures)) {
    const x = f as { erratum?: string; notes?: string[] }
    if (typeof x.erratum === 'string') keys.add(x.erratum)
    x.notes?.forEach((k) => keys.add(k))
  }
  it('finds the erratum and note keys', () => {
    expect(keys.size).toBeGreaterThanOrEqual(6)
  })
  it.each([...keys])('%s exists in en and fa', (k) => {
    expect((en as Record<string, string>)[k]?.trim(), `en ${k}`).toBeTruthy()
    expect((fa as Record<string, string>)[k]?.trim(), `fa ${k}`).toBeTruthy()
  })
})
