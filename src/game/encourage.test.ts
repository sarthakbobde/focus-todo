import { describe, expect, it } from 'vitest'
import { encourage } from './format'

describe('encouragement for the next goal', () => {
  it('cheers instead of showing a bare fraction', () => {
    expect(encourage('first', 0, 1)).toMatch(/Start now/)
    expect(encourage('tasks10', 9, 10)).toMatch(/One more/)
    expect(encourage('tasks10', 8, 10)).toMatch(/So close/)
    expect(encourage('tasks10', 5, 10)).toMatch(/halfway.*5 to go/)
    expect(encourage('sessions100', 3, 100)).toMatch(/Great start, 97 to go/)
    expect(encourage('hours100', 120, 6000)).toMatch(/98 h to go/)
    expect(encourage('streak3', 0, 3)).toMatch(/3 to go/)
  })
})
