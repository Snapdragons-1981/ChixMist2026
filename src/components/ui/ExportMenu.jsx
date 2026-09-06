import { useState, useRef, useEffect } from 'react'

/**
 * Reusable export menu that lets the user choose Excel or PDF.
 *
 * @param {Object} props
 * @param {Array<Object>} props.rows - Array of plain objects (headers = object keys).
 * @param {string} props.filename - Base filename (without extension).
 * @param {string} [props.title] - Optional PDF title.
 * @param {string} [props.subtitle] - Optional PDF subtitle.
 */
export default function ExportMenu({ rows, filename, title, subtitle }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    function onClick(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  async function handleExport(type) {
    setOpen(false)
    const { exportToExcel, exportToPdf } = await import('../../utils/exportData')

    if (!rows || rows.length === 0) return
    if (type === 'excel') exportToExcel(rows, filename)
    else exportToPdf(rows, filename, { title, subtitle })
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(o => !o)}
        className="border border-gray-200 dark:border-gray-700 rounded-lg px-4 py-2 text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 inline-flex items-center gap-1.5"
      >
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
          <polyline points="7 10 12 15 17 10"/>
          <line x1="12" y1="15" x2="12" y2="3"/>
        </svg>
        Export Data
        <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2">
          <polyline points="6 9 12 15 18 9"/>
        </svg>
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-44 bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg py-1 z-40">
          <button
            onClick={() => handleExport('excel')}
            className="w-full flex items-center gap-2 px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
          >
            <span>📊</span> Excel (.xlsx)
          </button>
          <button
            onClick={() => handleExport('pdf')}
            className="w-full flex items-center gap-2 px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
          >
            <span>📄</span> PDF (.pdf)
          </button>
        </div>
      )}
    </div>
  )
}