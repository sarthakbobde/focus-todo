import { useStore } from '../../store'
import { Icon } from '../icons'
import { BarChart, Donut, PALETTE } from './charts'

// Shown until the first session exists. A page of zeros and blank charts says nothing, so we welcome the user,
// offer the one action that fills it, and show a clearly-labelled EXAMPLE of what they are about to get.
const DAYS = [50, 75, 25, 100, 75, 0, 50, 125, 75, 100, 50, 75, 125, 100]
const SLICES = [{ label: 'Work', value: 420 }, { label: 'Study', value: 250 }, { label: 'Fitness', value: 90 }]
const EXAMPLE_CARDS = [['Today', '4', '1h 40m focus'], ['This week', '17', '7h 5m focus'], ['This month', '62', '25h 50m focus'], ['All time', '240', '100h focus']]

export function EmptyStats() {
  const start = useStore((s) => s.start)
  return (
    <div className="reports empty-stats">
      <div className="panel empty-hero">
        <div className="emoji" aria-hidden="true">📊</div>
        <h3>No stats yet</h3>
        <p>Finish your first focus session and this page fills with your focus time, trends, streaks and best hours of the day.</p>
        <button className="primary" onClick={start}><Icon name="play" /> Start a focus session</button>
      </div>

      <div className="example" role="img" aria-label="Example of the charts you will see here, using made-up numbers">
        <span className="example-tag">Example · made-up numbers</span>
        <div className="kpis">
          {EXAMPLE_CARDS.map(([h, n, f]) => (
            <div className="card" key={h}><h4>{h}</h4><div className="big">{n} <span>🍅</span></div><div>{f}</div></div>
          ))}
        </div>
        <h3>Trend <small>(per day)</small></h3>
        <BarChart label="Example focus minutes per day" points={DAYS.map((v, i) => ({ label: String(i + 1).padStart(2, '0'), value: v }))} />
        <div className="dist">
          <Donut center="12h" label="Example focus time by project" slices={SLICES} />
          <ul>{SLICES.map((s, i) => <li key={s.label}><span className="dot" style={{ background: PALETTE[i] }} />{s.label}<b>{Math.floor(s.value / 60)}h {s.value % 60}m</b></li>)}</ul>
        </div>
      </div>
    </div>
  )
}
