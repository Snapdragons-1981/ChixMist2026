import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/recharts') || id.includes('node_modules/d3-') || id.includes('node_modules/internmap')) return 'charts'
          if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) return 'firebase'
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom') || id.includes('node_modules/react-router') || id.includes('node_modules/scheduler')) return 'react-vendor'
          if (id.includes('node_modules/xlsx')) return 'excel'
          if (id.includes('node_modules/jspdf') || id.includes('node_modules/canvg') || id.includes('node_modules/dompurify') || id.includes('node_modules/html2canvas')) return 'pdf'
        },
      },
    },
  },
})
