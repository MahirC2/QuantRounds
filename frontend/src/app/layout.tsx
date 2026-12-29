import type { Metadata } from 'next'
import { ProgressProvider } from '@/lib/storage'
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'QuantRounds — C++ Interview Practice for Quant Developers', template: '%s · QuantRounds' },
  description: 'Practice C++ for quant developer interviews with interactive market data, order book, and latency problems. Compile and test your code in the browser.',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className="dark" data-scroll-behavior="smooth">
    <body><ProgressProvider>{children}</ProgressProvider></body>
  </html>
}
