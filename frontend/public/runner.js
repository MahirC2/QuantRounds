// Classic worker. The browser-only Clang bundle and WASI runtime are served locally.
importScripts('/clang/toolchain.js')

const clang = self.clangWasmToolchain
const outputLimit = 16 * 1024
let toolchain

async function runCase(artifact, index) {
  let input = index + '\n'
  let bytes = 0
  const encoder = new TextEncoder()
  function checkOutput(chunk) {
    bytes += encoder.encode(chunk).byteLength
    if (bytes > outputLimit) throw new Error('Output exceeded 16 KiB.')
  }

  // Each call starts a fresh instance, so globals are reset between cases.
  const result = await toolchain.execute(artifact, {
    args: [],
    stdin() {
      const chunk = input
      input = null
      return chunk
    },
    stdout: checkOutput,
    stderr: checkOutput,
  })
  if (result.exitCode !== 0) {
    throw new Error(result.stderr.trim() || 'Program exited with code ' + result.exitCode + '.')
  }
  return result.stdout.replace(/\r?\n$/, '')
}

self.onmessage = async ({ data: { source, count } }) => {
  try {
    toolchain ??= await clang.createToolchain({ baseUrl: new URL('/clang/', self.location.href) })
    self.postMessage({ type: 'compiling' })
    const { result, raw, error } = await toolchain.lock(() =>
      toolchain.captureCompilerOutput(() =>
        toolchain.runtime.compileArtifact(source, {
          language: 'CPP',
          fileName: 'main.cpp',
          compileArgs: [...clang.CLANG_DRIVER_DEFAULT_ARGS, '-std=gnu++20', '-O0'],
        }),
      ),
    )
    if (error) {
      // One malformed function can cause a second error for every harness call.
      const lines = clang.compilerDiagnostics(raw)
      const harness = lines.findIndex(line => line.startsWith('tests.cpp:'))
      const diagnostics = harness < 0 ? lines.join('\n') : lines.slice(0, harness).join('\n').trim() ||
        'Check that your function matches the starter signature.\n' + lines[harness]
      throw new Error(diagnostics || error.message || 'Compilation failed.')
    }

    const outputs = []
    for (let index = 0; index < count; index++) {
      self.postMessage({ type: 'running', index })
      try {
        outputs.push(await runCase(result, index))
      } catch (error) {
        throw new Error('Case ' + (index + 1) + ': ' + (error.message || error))
      }
    }
    self.postMessage({ type: 'done', outputs })
  } catch (error) {
    const message = String(error.message || error).slice(0, outputLimit)
    self.postMessage({ type: 'error', message })
  }
}
