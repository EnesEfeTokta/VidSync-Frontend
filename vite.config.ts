import fs from 'node:fs'
import { defineConfig, type PluginOption } from 'vite'
import react from '@vitejs/plugin-react-swc'

const certPairs = [
  { cert: './certs/cert.pem', key: './certs/key.pem' },
  { cert: './localhost+3.pem', key: './localhost+3-key.pem' },
]

const customCert = certPairs.find(
  (pair) => fs.existsSync(pair.cert) && fs.existsSync(pair.key)
)

const securityHeaders = {
  'Permissions-Policy': 'camera=(self), microphone=(self)',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
}

export default defineConfig(async ({ command }) => {
  const plugins: PluginOption[] = [react()]
  if (command === 'serve' && !customCert) {
    const { default: mkcert } = await import('vite-plugin-mkcert')
    plugins.push(mkcert())
  }

  return {
    plugins,
    server: {
      host: true,
      port: 3000,
      cors: true,
      headers: securityHeaders,
      ...(customCert
        ? {
            https: {
              cert: fs.readFileSync(customCert.cert),
              key: fs.readFileSync(customCert.key),
            },
          }
        : {}),
    },
    preview: {
      host: true,
      port: 3000,
      headers: securityHeaders,
      ...(customCert
        ? {
            https: {
              cert: fs.readFileSync(customCert.cert),
              key: fs.readFileSync(customCert.key),
            },
          }
        : {}),
    },
  }
})
