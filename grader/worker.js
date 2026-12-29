import { parentPort, workerData } from 'node:worker_threads'
import { createToolchain, CLANG_DRIVER_DEFAULT_ARGS } from '@live-codes/clang-wasm/toolchain'

const maxWasmMemoryBytes = 128 * 1024 * 1024

// The Node entry loads the pinned Clang WASM assets from the npm package.
// Both compilation and the guest's WASI filesystem are in memory.
const clang = await createToolchain()
let artifact
try {
  artifact = await clang.runtime.compileArtifact(workerData, {
    language: 'CPP',
    fileName: 'main.cpp',
    compileArgs: [...CLANG_DRIVER_DEFAULT_ARGS, '-std=c++20', '-O0'],
    maxWasmMemoryBytes,
  })
} catch {
  // Diagnostics can contain the private test harness.
  parentPort.postMessage({ id: 6 })
}

if (artifact) {
  parentPort.postMessage({ running: true })
  try {
    const { exitCode, stdout } = await clang.execute(artifact, {
      maxWasmMemoryBytes,
      maxOutputBytes: 16 * 1024,
      stdin: () => null,
    })
    parentPort.postMessage(exitCode === 0
      ? { id: 3, stdout: Buffer.from(stdout).toString('base64') }
      : { id: 11 })
  } catch {
    parentPort.postMessage({ id: 11 })
  }
}
