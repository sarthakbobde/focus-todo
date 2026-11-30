// Pure logic for the website blocker. No chrome.* calls here, so it is unit tested in Node.

export const DEFAULT_BLOCKLIST = ['facebook.com', 'twitter.com', 'x.com', 'instagram.com', 'reddit.com', 'youtube.com', 'tiktok.com', 'netflix.com']

// Blocklist entries end up inside declarativeNetRequest URL filters, where `*`, `|`, `^` and `/` are operators.
// Accept only plain hostnames so a pasted URL or a typo can never widen a rule (e.g. "*" would block everything).
const HOST = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/

export function normalizeDomain(input: string): string | null {
  let s = input.trim().toLowerCase()
  if (!s) return null
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, '') // strip a scheme if the user pasted a URL
  s = s.replace(/^www\./, '').split(/[/?#:]/)[0] // drop path, query, port; "www." is implied (we match subdomains)
  // A real TLD always contains a letter; all-numeric means an IP address or a typo, which we don't block.
  return HOST.test(s) && /[a-z]/.test(s.slice(s.lastIndexOf('.') + 1)) ? s : null
}

export function parseBlocklist(text: string): { domains: string[]; rejected: string[] } {
  const domains = new Set<string>(), rejected: string[] = []
  for (const line of text.split(/[\n,;\s]+/)) {
    if (!line.trim()) continue
    const d = normalizeDomain(line)
    if (d) domains.add(d); else rejected.push(line.trim())
  }
  return { domains: [...domains].sort(), rejected }
}

export interface DnrRule {
  id: number
  priority: number
  action: { type: 'redirect'; redirect: { extensionPath: string } }
  condition: { urlFilter: string; resourceTypes: ['main_frame'] }
}

// One rule per domain. `||domain^` matches the domain and all its subdomains, on any scheme, and only
// at a hostname boundary (so "x.com" does not block "box.com" or "x.com.evil.example").
export function buildRules(domains: string[], blockedPage = '/blocked.html'): DnrRule[] {
  return domains.map((d, i) => ({
    id: i + 1,
    priority: 1,
    action: { type: 'redirect', redirect: { extensionPath: blockedPage } },
    condition: { urlFilter: `||${d}^`, resourceTypes: ['main_frame'] }, // top-level navigations only: embeds keep working
  }))
}

// The PWA sends "focusing until T". A compromised page must not be able to block sites for long, and a stale
// or nonsense value must mean "not focusing".
export const MAX_LEASE_MS = 10 * 60_000
export function validLease(until: unknown, now: number): number | null {
  if (typeof until !== 'number' || !Number.isFinite(until)) return null
  if (until <= now) return null
  return Math.min(until, now + MAX_LEASE_MS)
}

// chrome.permissions wants match patterns, one per origin.
export const originPatterns = (domains: string[]) => domains.flatMap((d) => [`*://${d}/*`, `*://*.${d}/*`])

export function originOf(url: string | undefined): string | null {
  try { return url ? new URL(url).origin : null } catch { return null }
}
