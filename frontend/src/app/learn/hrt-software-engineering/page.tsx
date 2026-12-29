import { connection } from 'next/server'
import { BankNotice } from '@/components/bank-notice'
import { Header } from '@/components/catalog'
import { HrtPrepGuide } from '@/components/hrt-prep'
import { hrtPrepSections } from '@/lib/hrt-prep'
import { getCatalog } from '@/lib/problem-source'
import '../path.css'

export const metadata = {
  title: 'HRT Software Engineering Prep',
  description: 'Practice coding, debugging, and technical design for Hudson River Trading software engineering interviews with original QuantRounds exercises.',
}

export default async function HrtPrepPage() {
  await connection()
  const problems = await getCatalog()
  return <>
    <Header problems={problems ?? []} learn />
    <main>
      {problems ? <HrtPrepGuide sections={hrtPrepSections(problems)} /> : <BankNotice unavailable />}
    </main>
  </>
}
