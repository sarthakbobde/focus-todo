import { describe, expect, it } from 'vitest'
import { nextGoal } from './achievements'

const a = (id: string, value: number, target: number, earned = false) => ({ id, value, target, earned })

describe('the suggested next goal', () => {
  it('never suggests Welcome Back, which cannot be aimed at', () => {
    expect(nextGoal([a('comeback', 0, 1), a('early', 0, 1)])?.id).toBe('early')
    expect(nextGoal([a('comeback', 0, 1)])).toBeUndefined()
  })
  it('prefers the one you are furthest along', () => {
    expect(nextGoal([a('first', 0, 1), a('tasks10', 7, 10), a('sessions100', 20, 100)])?.id).toBe('tasks10')
  })
  it('skips earned ones; with no progress picks the least effort', () => {
    expect(nextGoal([a('x', 1, 1, true), a('hours100', 0, 6000), a('night', 0, 1)])?.id).toBe('night')
  })
})
