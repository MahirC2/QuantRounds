import type { NextConfig } from 'next'

const config: NextConfig = {
  output: 'standalone',
  devIndicators: false,
  poweredByHeader: false,
  logging: { incomingRequests: { ignore: [/^\/login\/oauth2\/code\//] } },
  turbopack: { root: process.cwd() },
}

export default config
