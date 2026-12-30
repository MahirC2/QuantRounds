import type { Metadata } from 'next'
import { ProgressProvider } from '@/lib/storage'
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'QuantRounds — Quant Developer and Trader Interview Practice', template: '%s · QuantRounds' },
  description: 'Prepare for quant developer and trader interviews with C++ challenges, probability and risk drills, and a market-making simulator.',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className="dark" data-scroll-behavior="smooth">
    <body><ProgressProvider>{children}</ProgressProvider></body>
  </html>
}
