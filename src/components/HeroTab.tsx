import { TreasureChest } from './TreasureChest'
import { Army } from './Army'
import { BattlePanel } from './Battle'
import { Hero } from './Hero'
import { Pets } from './Pets'
import { Quests } from './Quests'

// The RPG side of the app: the daily fight, your hero and gear, your army, and your pets. (The Forest tab keeps the trees,
// records, the recap and the shop.)
export function HeroTab() {
  return (
    <section className="forest-page hero-page">
      <div className="forest-cols">
        <div className="fcol"><Quests /><BattlePanel /><Hero /></div>
        <div className="fcol"><TreasureChest /><Army /><Pets /></div>
      </div>
    </section>
  )
}
