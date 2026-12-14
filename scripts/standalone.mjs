import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
import { loadEnv } from 'vite'

const env = loadEnv('production', process.cwd(), 'VITE_')

const { outputFiles } = await build({
  entryPoints: ['src/main.tsx'],
  outdir: 'standalone',
  bundle: true,
  write: false,
  minify: true,
  format: 'iife',
  target: 'es2022',
  define: {
    'process.env.NODE_ENV': '"production"',
    // The downloadable game stays offline; an optional support address still works.
    'import.meta.env': JSON.stringify({ VITE_OFFLINE_BUILD: 'true', VITE_SUPPORT_EMAIL: env.VITE_SUPPORT_EMAIL ?? '' }),
  },
  loader: { '.woff': 'dataurl', '.woff2': 'dataurl' },
})

const javascript = outputFiles.find(file => file.path.endsWith('.js')).text
const styles = outputFiles.find(file => file.path.endsWith('.css')).text
const template = await readFile('index.html', 'utf8')
const inline = [
  '<!-- Source and third-party notices are included with this distribution. -->',
  `<style>${styles.replace(/<\/style/gi, '<\\/style')}</style>`,
  `<script>${javascript.replace(/<\/script/gi, '<\\/script')}</script>`,
].join('\n')
await writeFile('play.html', template.replace('<script type="module" src="/src/main.tsx"></script>', () => inline))
