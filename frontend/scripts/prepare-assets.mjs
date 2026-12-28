import { cpSync, copyFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import './prepare-clang.mjs'

// Serve the editor and its workers from this app, including in offline development.
const require = createRequire(import.meta.url)
const root = dirname(require.resolve('monaco-editor/package.json'))
cpSync(join(root, 'min/vs'), 'public/monaco/vs', { recursive: true })
for (const file of ['LICENSE', 'ThirdPartyNotices.txt']) {
  copyFileSync(join(root, file), join('public/monaco', file))
}
