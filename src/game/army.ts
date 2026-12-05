// The army: which units you own and what they add. Pure and derived from the purchase records, like everything else.
// Units are numbered per type (army-archer-1, army-archer-2, ...) so two devices recruiting the same unit make ONE purchase.
import { dayKey } from '../time'
import type { Unlock } from '../types'
import { ARMY } from './balance'
import { CATALOG, type Item } from './unlocks'
import { UNITS, unitType } from './unitTypes'

export interface Unit { id: string; type: string; n: number; at: number }

/** Every unit you own, oldest purchase first, trimmed to the army size cap (so an offline overspend on two devices
 *  can never give more than the cap, and which units count is the same everywhere). */
export function armyUnits(unlocks: Unlock[]): Unit[] {
  const known = new Map(CATALOG.filter((i) => i.category === 'army').map((i) => [i.id, i.key]))
  const units: Unit[] = []
  for (const u of unlocks) {
    const key = known.get(u.id)
    if (u.deleted || !key) continue
    const [type, n] = [key.slice(0, key.lastIndexOf('-')), Number(key.slice(key.lastIndexOf('-') + 1))]
    units.push({ id: u.id, type, n, at: u.updatedAt })
  }
  units.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))
  return units.slice(0, ARMY.total)
}

/** The units you already had on a given local day. */
export const armyOn = (units: Unit[], day: string, tz: string) => units.filter((u) => dayKey(u.at, tz) <= day)

export function armySummary(units: Unit[]) {
  const counts: Record<string, number> = Object.fromEntries(UNITS.map((u) => [u.id, 0]))
  let bonus = 0
  for (const u of units) { counts[u.type] = (counts[u.type] ?? 0) + 1; bonus += unitType(u.type)?.power ?? 0 }
  return { counts, bonus, size: units.length }
}

/** Why this unit cannot be recruited right now (null = it can). Units are recruited in order, up to the caps. */
export function recruitBlock(item: Item, unlocks: Unlock[]): string | null {
  if (item.category !== 'army') return null
  const units = armyUnits(unlocks), type = item.key.slice(0, item.key.lastIndexOf('-')), n = Number(item.key.slice(item.key.lastIndexOf('-') + 1))
  if (units.length >= ARMY.total) return `Your army is full (${ARMY.total} units).`
  const have = units.filter((u) => u.type === type).length
  if (have >= ARMY.perType) return `You already have ${ARMY.perType} ${unitType(type)?.name ?? type}s.`
  if (n !== have + 1) return 'Recruit them in order.'
  return null
}

/** The next unit of a type you could recruit, or null when that type is maxed or the army is full. */
export function nextRecruit(type: string, unlocks: Unlock[]): Item | null {
  const have = armyUnits(unlocks).filter((u) => u.type === type).length
  const item = CATALOG.find((i) => i.id === `army-${type}-${have + 1}`)
  return item && !recruitBlock(item, unlocks) ? item : null
}
