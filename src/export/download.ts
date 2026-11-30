import { exportFileName, type Sheet } from './build'
import { toCsv } from './csv'
import type { DayRange } from '../reports/compute'

function save(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}

export function downloadXlsx(sheets: Sheet[], range: DayRange): Promise<void> {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = (e) => {
      w.terminate()
      if (!e.data.ok) return reject(new Error(e.data.error))
      save(new Blob([e.data.buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), exportFileName(range, 'xlsx'))
      resolve()
    }
    w.onerror = (e) => { w.terminate(); reject(new Error(e.message)) }
    w.postMessage(sheets)
  })
}

// CSV carries the raw session rows: the most useful single table for pivoting elsewhere.
export function downloadCsv(sheets: Sheet[], range: DayRange) {
  const s = sheets.find((x) => x.name === 'Sessions')!
  save(new Blob([toCsv(s)], { type: 'text/csv;charset=utf-8' }), exportFileName(range, 'csv'))
}
