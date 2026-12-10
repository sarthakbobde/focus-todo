import { useMemo } from 'react'
import { useStore } from '../store'
import { wildsOf } from './critters'

/** Your lead critter (or null): the partner who walks, fights and grows beside your hero. */
export function useLead() {
  const sessions = useStore((s) => s.sessions), unlocks = useStore((s) => s.unlocks)
  return useMemo(() => wildsOf(sessions, unlocks).lead, [sessions, unlocks])
}
