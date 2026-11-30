import { DEFAULT_BLOCKLIST, normalizeDomain, originOf, originPatterns, parseBlocklist } from './rules.js'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const status = (msg: string, bad = false) => { const s = $('status'); s.textContent = msg; s.className = bad ? 'bad' : 'good' }

async function load() {
  const cfg = await chrome.storage.sync.get({ blocklist: DEFAULT_BLOCKLIST, appOrigin: '' })
  $<HTMLTextAreaElement>('blocklist').value = (cfg.blocklist as string[]).join('\n')
  $<HTMLInputElement>('appOrigin').value = cfg.appOrigin as string
  const { bridgeError } = await chrome.storage.local.get({ bridgeError: '' })
  if (bridgeError) status(`Could not connect to the app: ${bridgeError}`, true)
}

$('save').addEventListener('click', () => {
  const { domains, rejected } = parseBlocklist($<HTMLTextAreaElement>('blocklist').value)
  const origin = originOf($<HTMLInputElement>('appOrigin').value.trim())
  if (!origin || !/^https?:$/.test(new URL(origin).protocol)) return status('Enter the address of your Focus Todo app, for example https://focus.example.com', true)
  if (rejected.length) return status(`These are not valid domains: ${rejected.join(', ')}`, true)

  // chrome.permissions.request must be called synchronously inside the click (a "user gesture"). We only ask for
  // the sites to block and the app itself, never "all websites".
  chrome.permissions.request({ origins: [...originPatterns(domains), `${origin}/*`] }).then(async (granted) => {
    if (!granted) return status('Permission was not granted, so nothing was saved.', true)
    await chrome.storage.sync.set({ blocklist: domains, appOrigin: origin })
    $<HTMLTextAreaElement>('blocklist').value = domains.join('\n')
    status(`Saved. Blocking ${domains.length} site${domains.length === 1 ? '' : 's'} during focus sessions on ${origin}.`)
  })
})

void load()
export { normalizeDomain }
