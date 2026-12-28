import { copyFile, cp, mkdir } from 'node:fs/promises'

// Resolve from the project dependency, including when npm hoists it in a workspace.
const bundle = import.meta.resolve('@live-codes/clang-wasm/iife/toolchain')
const pkg = new URL('../', bundle)
const out = new URL('../public/clang/', import.meta.url)

await mkdir(out, { recursive: true })
await cp(new URL('assets/bin/', pkg), new URL('bin/', out), { recursive: true })
await Promise.all([
  copyFile(new URL(bundle), new URL('toolchain.js', out)),
  copyFile(new URL('assets/runtime-manifest.v1.json', pkg), new URL('runtime-manifest.v1.json', out)),
  copyFile(new URL('LICENSE', pkg), new URL('LICENSE.txt', out)),
  copyFile(new URL('THIRD-PARTY-NOTICES.md', pkg), new URL('THIRD-PARTY-NOTICES.md', out)),
])
