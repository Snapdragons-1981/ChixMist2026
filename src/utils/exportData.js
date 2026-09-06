import * as XLSX from 'xlsx'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'

/**
 * Export a dataset to an Excel (.xlsx) file.
 *
 * @param {Array<Object>} rows - Array of plain objects (key/display value).
 * @param {string} filename - Base name without extension.
 */
export function exportToExcel(rows, filename) {
  const sheet = XLSX.utils.json_to_sheet(rows)
  // Auto-size columns for readability
  const columnWidths = {}
  rows.forEach(r => Object.keys(r).forEach(k => {
    const len = (r[k] ? String(r[k]).length : 0)
    columnWidths[k] = Math.max(columnWidths[k] || 0, len)
  }))
  sheet['!cols'] = Object.values(columnWidths).map(w => ({ wch: Math.min(w + 2, 40) }))
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, sheet, 'Data')
  XLSX.writeFile(wb, `${filename}.xlsx`)
}

/**
 * Export a dataset to a PDF (.pdf) file.
 *
 * @param {Array<Object>} rows - Array of plain objects.
 * @param {string} filename - Base name without extension.
 * @param {Object} [options] - Optional { title, subtitle }.
 */
export function exportToPdf(rows, filename, options = {}) {
  const doc = new jsPDF({ orientation: 'landscape' })
  let startY = 14
  if (options.title) {
    doc.setFontSize(14)
    doc.setFont('helvetica', 'bold')
    doc.text(options.title, 14, 16)
    startY = 20
    if (options.subtitle) {
      doc.setFontSize(10)
      doc.setFont('helvetica', 'normal')
      doc.setTextColor(120)
      doc.text(options.subtitle, 14, 25)
      doc.setTextColor(0)
      startY = 28
    }
  }

  const head = Object.keys(rows[0] || {})
  const body = rows.map(r => head.map(h => r[h] == null ? '' : String(r[h])))
  autoTable(doc, {
    head: [head],
    body,
    startY,
    headStyles: { fillColor: [17, 24, 39], fontSize: 8 },
    styles: { fontSize: 8, cellPadding: 2 },
    margin: { left: 14, right: 14 },
  })
  doc.save(`${filename}.pdf`)
}
