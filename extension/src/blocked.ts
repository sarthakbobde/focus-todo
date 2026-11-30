// "Stay focused" page. Shows how long the focus lease has left.
const el = document.getElementById('left') as HTMLElement
async function tick() {
  const { until } = await chrome.storage.session.get('until')
  const ms = typeof until === 'number' ? until - Date.now() : 0
  el.textContent = ms > 0 ? `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}` : 'done'
}
void tick(); setInterval(tick, 1000)
