import type { Sheet } from './build'
import { sheetsToXlsx } from './xlsx'

self.onmessage = async (e: MessageEvent<Sheet[]>) => {
  try {
    const buf = await sheetsToXlsx(e.data)
    ;(self as unknown as Worker).postMessage({ ok: true, buf }, [buf])
  } catch (err) {
    ;(self as unknown as Worker).postMessage({ ok: false, error: String(err) })
  }
}
