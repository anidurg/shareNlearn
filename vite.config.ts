import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import netlify from '@netlify/vite-plugin'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

// Netlify supplies COMMIT_REF and CONTEXT during deploys. Local builds use git.
function localCommit() {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  } catch {
    return 'unknown'
  }
}

const commit = process.env.COMMIT_REF || localCommit()
const deployment = process.env.CONTEXT || 'local'
const builtAt = new Date().toISOString()

export default defineConfig({
  plugins: [react(), netlify(), ...(process.env.SHARE_N_LEARN_NATIVE_RELEASE === '1' ? [{
    name: 'native-release-pdf-exclusion',
    enforce: 'pre' as const,
    resolveId(source: string) {
      if (/(^|\/)DocumentViewer(?:\.tsx)?$/.test(source)) {
        return fileURLToPath(new URL('./src/components/DocumentViewer.native.tsx', import.meta.url))
      }
      if (source.startsWith('pdfjs-dist')) {
        throw new Error('PDF.js must not be bundled in the native release build: ' + source)
      }
      return null
    },
  }] : [])],
  define: {
    'import.meta.env.VITE_BUILD_COMMIT': JSON.stringify(commit.slice(0, 8)),
    'import.meta.env.VITE_BUILD_CONTEXT': JSON.stringify(deployment),
    'import.meta.env.VITE_BUILD_TIME': JSON.stringify(builtAt),
  },
})
