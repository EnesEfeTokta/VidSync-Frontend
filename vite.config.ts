import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'
import fs from 'fs'

const hasLocalCerts =
  fs.existsSync('./localhost+3-key.pem') && fs.existsSync('./localhost+3.pem')

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    ...(hasLocalCerts
      ? {
          https: {
            key: fs.readFileSync('./localhost+3-key.pem'),
            cert: fs.readFileSync('./localhost+3.pem'),
          },
        }
      : {}),
  },
})
