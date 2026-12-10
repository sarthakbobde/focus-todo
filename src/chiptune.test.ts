import { describe, expect, it } from 'vitest'
import { TUNES, freq, stepsOf } from './chiptune'

describe('chiptune', () => {
  it('turns note names into frequencies (A4 = 440 Hz, an octave doubles)', () => {
    expect(freq('A4')).toBe(440); expect(freq('A5')).toBe(880); expect(freq('C4')).toBeCloseTo(261.63, 1); expect(freq('r')).toBe(0)
  })
  it('every note of every tune is a real note, and the voices of a tune line up', () => {
    for (const [name, t] of Object.entries(TUNES)) {
      for (const v of [t.lead, t.harmony ?? [], t.bass]) for (const [n, d] of v) { expect(n === 'r' || freq(n) > 0, `${name}: ${n}`).toBe(true); expect(d).toBeGreaterThan(0) }
      if (t.loop) { expect(stepsOf(t.bass), name).toBe(stepsOf(t.lead)); if (t.harmony) expect(stepsOf(t.harmony), name).toBe(stepsOf(t.lead)) }
    }
  })
})
