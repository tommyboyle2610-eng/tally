import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/** Writes sw.js with the list of built files, so the web app opens offline after one visit. */
let base = '/'
const offline = (): Plugin => ({
  name: 'offline',
  apply: 'build',
  configResolved: (c) => void (base = c.base),
  generateBundle(_, bundle) {
    // Other alphabets' fonts load when a page first needs them.
    const files = Object.keys(bundle).filter((f) => /\.(js|css)$/.test(f) || /latin-(?!ext).*\.woff2$/.test(f)).map((f) => base + f)
    const list = [base, `${base}manifest.webmanifest`, `${base}icon.svg`, ...files.sort()]
    const version = createHash('sha256').update(JSON.stringify(list)).update(readFileSync('index.html')).digest('hex').slice(0, 12)
    const source = readFileSync('src/sw.js', 'utf8').replace('__VERSION__', version).replace('[/* files */]', JSON.stringify(list))
    this.emitFile({ type: 'asset', fileName: 'sw.js', source })
  },
})

export default defineConfig({ plugins: [react(), offline()], build: { chunkSizeWarningLimit: 1500 } })
