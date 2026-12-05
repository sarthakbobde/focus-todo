import ExcelJS from 'exceljs'
import type { Sheet } from './build'

const NUMFMT = { date: 'yyyy-mm-dd', datetime: 'yyyy-mm-dd hh:mm', minutes: '0.0', int: '0', percent: '0.0%' } as const

// Runs inside a Web Worker (see worker.ts) so a large history cannot freeze the UI.
export async function sheetsToXlsx(sheets: Sheet[]): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Focus Todo'
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name, { views: [{ state: 'frozen', ySplit: 1 }] })
    ws.columns = s.columns.map((c) => ({ header: c.header, width: c.width, style: c.fmt ? { numFmt: NUMFMT[c.fmt] } : {} }))
    ws.getRow(1).font = { bold: true }
    for (const row of s.rows) ws.addRow(row)
    if (s.columns.length && s.rows.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: s.columns.length } }
  }
  // exceljs returns a Node Buffer or a Uint8Array depending on the runtime. postMessage can only
  // *transfer* a real ArrayBuffer, so normalise (this copy is a one-off, a few MB at most).
  const out = (await wb.xlsx.writeBuffer()) as unknown as ArrayLike<number>
  return new Uint8Array(out).buffer as ArrayBuffer
}
