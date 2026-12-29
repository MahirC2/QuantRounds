import Image from 'next/image'
import Link from 'next/link'
import { connection } from 'next/server'
import { getCatalog } from '@/lib/problem-source'
import { BankNotice } from '@/components/bank-notice'
import { ChevronDown, CheckCheck, CodeXml, Grid2X2, MousePointerClick, Terminal } from 'lucide-react'
import { Brand } from '@/components/brand'
import { Catalog, Header, StartButton } from '@/components/catalog'
import { Button } from '@/components/ui/button'

const steps = [
  [MousePointerClick, 'Pick a problem', 'Choose a trading scenario. Read the constraints and step through the sample input and output.'],
  [CodeXml, 'Write C++', 'Complete the starter function in the editor. Sign in to pick up your draft on another device.'],
  [CheckCheck, 'Test and submit', 'Run public tests in your browser. When you’re ready, submit your solution to the grader for public and hidden tests.'],
] as const

const questions = [
  ['Do I need to install a compiler?', 'No. On the first run, your browser downloads about 30 MB of compiler files. Clang compiles your C++20 solution to WebAssembly and runs the tests locally.'],
  ['What happens when I submit?', 'Run tests checks the public examples in this browser. Passing them marks the problem as practiced. Submit sends your code to the grader. Passing every public and hidden case marks the problem as solved. Signed-in submissions are saved in your history.'],
  ['Do I need an account?', 'You can try every problem as a guest. Guest drafts and bookmarks stay in this browser. Sign in to sync drafts and bookmarks, track your streak and review past submissions. You can choose which guest drafts to import.'],
  ['What C++ experience do I need?', 'Start with the easy problems if you know functions, loops, and vectors. The harder problems ask you to reason about data structures, execution order, and edge cases.'],
  ['Can I measure the latency of my solution?', 'When the grader reports CPU time or peak memory, you’ll see those measurements for the entire test run. They include the test code and can vary between runs. Measuring the latency of a single operation requires a separate benchmark.'],
]

export default async function Home() {
  await connection()
  const problems = await getCatalog()
  return <>
    <Header problems={problems ?? []} />
    <main>
      <section className="hero">
        <div className="wrap">
          <div className="chip" aria-hidden="true">
            <Image src="/processor.png" alt="" width={1536} height={1024} sizes="(max-width: 760px) 100vw, 740px" preload />
          </div>
          <div className="hero-copy">
            <div className="eyebrow"><Terminal size={17} strokeWidth={2.4}/> Quant developer interview prep</div>
            <h1>Master low-latency<br/><span>C++ engineering.</span></h1>
            <p>Prepare for high-frequency trading interviews with C++ challenges on market data, latency, and order books.</p>
            <div className="hero-actions">
              <StartButton problems={problems ?? []} />
              <Button asChild variant="outline" size="lg"><Link href="/problems"><Grid2X2 size={16}/> Browse problems</Link></Button>
            </div>
          </div>
        </div>
      </section>
      {problems?.length ? <Catalog problems={problems} /> : <BankNotice unavailable={problems === null} />}
      <section id="how-it-works" className="wrap section-pad border-t border-border" aria-labelledby="how-heading">
        <h2 id="how-heading">How it works</h2>
        <div className="mt-9 grid gap-8 md:grid-cols-3 md:gap-14">
          {steps.map(([Icon, title, text]) => <div key={title}>
            <Icon className="mb-4 text-primary" size={24} />
            <h3 className="text-xl font-semibold tracking-tight">{title}</h3>
            <p className="mt-2 max-w-sm text-[15px] leading-relaxed text-muted-foreground">{text}</p>
          </div>)}
        </div>
      </section>
      <section id="faq" className="wrap section-pad grid items-start gap-6 border-t border-border md:grid-cols-[.65fr_1fr]" aria-labelledby="faq-heading">
        <h2 id="faq-heading">Frequently asked questions</h2>
        <div>
          {questions.map(([title, text]) => <details key={title} className="group border-b border-border first:-mt-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-base font-medium">
              {title}<ChevronDown className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180" size={18}/>
            </summary>
            <p className="pr-6 pb-5 text-[15px] leading-relaxed text-muted-foreground">{text}</p>
          </details>)}
        </div>
      </section>
    </main>
    <footer className="border-t border-border">
      <div className="wrap flex flex-wrap items-center justify-between gap-5 py-8"><Brand />
        <Link href="/problems" className="text-sm text-muted-foreground hover:text-white">Browse problems →</Link>
      </div>
    </footer>
  </>
}
