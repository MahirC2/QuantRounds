import Image from 'next/image'
import { ChevronDown, CheckCheck, CodeXml, Grid2X2, MousePointerClick, Terminal } from 'lucide-react'
import { Brand } from '@/components/brand'
import { Catalog, Header, StartButton } from '@/components/catalog'
import { Button } from '@/components/ui/button'

const steps = [
  [MousePointerClick, 'Pick a problem', 'Choose a trading scenario. Read the constraints and step through the sample input and output.'],
  [CodeXml, 'Write C++', 'Complete the starter function in the editor. Your changes stay in this browser between visits.'],
  [CheckCheck, 'Run the tests', 'Compare your output with each expected result. Use a hint or read the solution when you need it.'],
] as const

const questions = [
  ['Do I need to install a compiler?', 'No. On the first run, your browser downloads about 30 MB of compiler files. Clang compiles your C++20 solution to WebAssembly and runs the tests locally.'],
  ['Do I need an account?', 'You can try all five problems without signing up. Drafts, bookmarks, and completed problems are saved in this browser when local storage is available.'],
  ['What C++ experience do I need?', 'Start with the easy problems if you know functions, loops, and vectors. The harder problems ask you to reason about data structures, execution order, and edge cases.'],
  ['Can I measure the latency of my solution?', 'These tests check correctness. Browser execution times depend on the device and WebAssembly runtime, so they cannot predict the latency of a native trading system.'],
]

export default function Home() {
  return <>
    <Header />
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
              <StartButton />
              <Button asChild variant="outline" size="lg"><a href="#problems"><Grid2X2 size={16}/> Browse problems</a></Button>
            </div>
          </div>
        </div>
      </section>
      <Catalog />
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
        <a href="#problems" className="text-sm text-muted-foreground hover:text-white">Back to problems ↑</a>
      </div>
    </footer>
  </>
}
