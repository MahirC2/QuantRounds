import { cp } from 'node:fs/promises'

// Local production runs mirror the two static asset copies in the Dockerfile.
for (const directory of ['public', '.next/static']) {
  await cp(directory, '.next/standalone/' + directory, { recursive: true })
}
