// Compiles (via tsc, see package.json "ext:build") then assembles extension/dist: static pages + manifest.json.
//   node extension/build.mjs            production manifest (least privilege)
//   EXT_TEST=1 node extension/build.mjs test manifest: pre-grants host access so the browser test needs no permission prompt.
//                                       NEVER ship a test build.
import { cpSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url)), dist = join(root, 'dist')
mkdirSync(dist, { recursive: true })
cpSync(join(root, 'static'), dist, { recursive: true })

const manifest = {
  manifest_version: 3,
  name: 'Focus Todo Site Blocker',
  version: '1.0.0',
  description: 'Blocks distracting websites while a Focus Todo focus session is running.',
  minimum_chrome_version: '120',
  permissions: ['declarativeNetRequest', 'storage', 'alarms', 'scripting'],
  // Nothing is granted at install. The options page asks for exactly the blocked sites and the app's own address.
  optional_host_permissions: ['*://*/*'],
  background: { service_worker: 'background.js', type: 'module' },
  options_page: 'options.html',
  ...(process.env.EXT_TEST === '1' ? { host_permissions: ['<all_urls>'] } : {}),
}
writeFileSync(join(dist, 'manifest.json'), JSON.stringify(manifest, null, 2))
console.log(`extension built in ${dist}${process.env.EXT_TEST === '1' ? ' (TEST manifest, do not ship)' : ''}`)
