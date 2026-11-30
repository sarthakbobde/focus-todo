import { describe, expect, it } from 'vitest'
import { buildRules, MAX_LEASE_MS, normalizeDomain, originOf, originPatterns, parseBlocklist, validLease } from './rules'

describe('normalizeDomain', () => {
  it('accepts hostnames and cleans up pasted URLs', () => {
    expect(normalizeDomain('Reddit.com')).toBe('reddit.com')
    expect(normalizeDomain('https://www.youtube.com/watch?v=1')).toBe('youtube.com')
    expect(normalizeDomain('  news.ycombinator.com:8080/item ')).toBe('news.ycombinator.com')
  })
  it('rejects anything that could change what a rule matches', () => {
    for (const bad of ['*', '*.com', 'a|b.com', 'x.com^', 'localhost', 'com', '-bad.com', 'bad-.com', 'a..com', '', '   ', 'exa mple.com', '[::1]', '1.2.3', 'a'.repeat(64) + '.com'])
      expect(normalizeDomain(bad), JSON.stringify(bad)).toBeNull()
  })
})

describe('normalizeDomain invariants', () => {
  it('a path or wildcard after the host is dropped, never carried into a rule', () => {
    expect(normalizeDomain('x.com/*')).toBe('x.com')
    expect(normalizeDomain('x.com/path|with^ops')).toBe('x.com')
  })
  it('whatever junk goes in, anything that comes out is a plain hostname (no filter operators)', () => {
    let r = 7; const rnd = () => (r = (r * 1664525 + 1013904223) % 4294967296) / 4294967296
    const alphabet = 'ab1.-*|^/:?#@ %\\[]'
    for (let i = 0; i < 5000; i++) {
      const junk = Array.from({ length: 1 + Math.floor(rnd() * 20) }, () => alphabet[Math.floor(rnd() * alphabet.length)]).join('')
      const out = normalizeDomain(junk)
      if (out !== null) expect(out, JSON.stringify(junk)).toMatch(/^[a-z0-9.-]+$/)
    }
  })
})

describe('parseBlocklist', () => {
  it('splits on newlines/commas/spaces, dedupes, sorts, and reports what it rejected', () => {
    const r = parseBlocklist('reddit.com\nhttps://www.Reddit.com/r/x, x.com  *\n;;nope')
    expect(r.domains).toEqual(['reddit.com', 'x.com'])
    expect(r.rejected).toEqual(['*', 'nope'])
  })
})

describe('buildRules', () => {
  const rules = buildRules(['x.com', 'reddit.com'])
  it('creates one boundary-anchored rule per domain with unique ids', () => {
    expect(rules.map((r) => r.id)).toEqual([1, 2])
    expect(rules[0].condition.urlFilter).toBe('||x.com^')
    expect(rules.every((r) => r.action.redirect.extensionPath === '/blocked.html')).toBe(true)
  })
  it('only affects top-level navigations, not embeds, scripts or API calls', () => {
    expect(rules.every((r) => r.condition.resourceTypes.length === 1 && r.condition.resourceTypes[0] === 'main_frame')).toBe(true)
  })
  it('produces nothing for an empty list', () => expect(buildRules([])).toEqual([]))
})

describe('validLease', () => {
  const now = 1_000_000
  it('accepts a future time and caps it', () => {
    expect(validLease(now + 30_000, now)).toBe(now + 30_000)
    expect(validLease(now + 24 * 3600_000, now)).toBe(now + MAX_LEASE_MS) // a hijacked page cannot block for a day
  })
  it('treats past, missing and nonsense values as not focusing', () => {
    for (const v of [now, now - 1, null, undefined, 'soon', NaN, Infinity, {}]) expect(validLease(v, now), String(v)).toBeNull()
  })
})

describe('helpers', () => {
  it('builds permission patterns for a domain and its subdomains', () => {
    expect(originPatterns(['x.com'])).toEqual(['*://x.com/*', '*://*.x.com/*'])
  })
  it('extracts origins safely', () => {
    expect(originOf('https://app.example.com/path?q=1')).toBe('https://app.example.com')
    expect(originOf('not a url')).toBeNull(); expect(originOf(undefined)).toBeNull()
  })
})
