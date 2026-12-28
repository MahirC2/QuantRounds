import type { NextConfig } from 'next'

const config: NextConfig = {
  output: 'standalone',
  outputFileTracingIncludes: { '/*': ['./content/problems/*.json'] },
  devIndicators: false,
  poweredByHeader: false,
  logging: { incomingRequests: { ignore: [/^\/login\/oauth2\/code\//] } },
  turbopack: { root: process.cwd() },
}

export default config
