import type { Cell, Sheet } from './build'

// CSV formula injection: Excel/Sheets execute a cell that starts with = + - @ (or tab / CR) as a formula,
// so a task titled `=HYPERLINK("http://evil","click")` would run when the file is opened. Prefixing a
// single quote makes the spreadsheet treat it as text. (Numbers and dates we generate are never prefixed.)
const DANGEROUS = /^[=+\-@\t\r]/
export const safeText = (s: string) => (DANGEROUS.test(s) ? `'${s}` : s)

const pad = (n: number) => String(n).padStart(2, '0')
function fmt(c: Cell, fmtKind?: string): string {
  if (c == null) return ''
  if (c instanceof Date) {
    // Dates were built as wall-clock-in-UTC (see wallClock), so read the UTC fields.
    const d = `${c.getUTCFullYear()}-${pad(c.getUTCMonth() + 1)}-${pad(c.getUTCDate())}`
    return fmtKind === 'datetime' ? `${d} ${pad(c.getUTCHours())}:${pad(c.getUTCMinutes())}` : d
  }
  if (typeof c === 'number') return String(c)
  return safeText(c)
}
const quote = (s: string) => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)

export function toCsv(sheet: Sheet): string {
  const lines = [sheet.columns.map((c) => quote(c.header)).join(',')]
  for (const row of sheet.rows) lines.push(row.map((c, i) => quote(fmt(c, sheet.columns[i]?.fmt))).join(','))
  return '﻿' + lines.join('\r\n') + '\r\n' // BOM so Excel reads UTF-8 correctly
}
