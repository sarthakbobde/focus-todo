// The army's unit types as plain data (no drawing code), so the shop catalogue can use them without a circular import.
import { ARMY } from './balance'

export interface UnitType { id: string; name: string; power: number; cost: number; blurb: string }
export const UNITS: UnitType[] = [
  { id: 'squire', name: 'Squire', power: 0.02, cost: 100, blurb: 'Keen and cheap. Carries the bags and swings a sword.' },
  { id: 'archer', name: 'Archer', power: 0.03, cost: 160, blurb: 'Patient aim from a safe distance.' },
  { id: 'knight', name: 'Knight', power: 0.05, cost: 260, blurb: 'Steady in plate, holds the line all day.' },
  { id: 'mage', name: 'Mage', power: 0.08, cost: 450, blurb: 'Turns a quiet hour into a storm of sparks.' },
]
export const unitType = (id: string) => UNITS.find((u) => u.id === id)
export const maxPower = () => {
  // the strongest army the caps allow: fill from the best type down
  let left = ARMY.total, sum = 0
  for (const u of [...UNITS].sort((a, b) => b.power - a.power)) { const n = Math.min(ARMY.perType, left); sum += n * u.power; left -= n }
  return sum
}
