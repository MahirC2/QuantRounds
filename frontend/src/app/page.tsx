import Link from 'next/link'
import { connection } from 'next/server'
import { ArrowRight, ChartCandlestick, ChevronDown, CodeXml, Compass, RotateCcw } from 'lucide-react'
import { Brand } from '@/components/brand'
import { Header } from '@/components/catalog'
import { learnHref, pathHref } from '@/lib/learning-path'
import { marketRounds } from '@/lib/market-making'
import { performanceLabHref } from '@/lib/performance-lab'
import { marketDataRecoveryPlaylist, tradingFundamentalsPlaylist } from '@/lib/practice-playlists'
import { getCatalog } from '@/lib/problem-source'
import { marketMakingHref, quantTraderHref } from '@/lib/quant-trader'
import styles from './home.module.css'

const roles = [
  {
    id: 'developer',
    title: 'Quant Developer',
    icon: CodeXml,
    description: 'Build the systems behind the trade. Write C++20 for order books, recover a broken market data feed, and measure the performance of your code.',
    exercises: [
      { title: marketDataRecoveryPlaylist.title, href: marketDataRecoveryPlaylist.href, description: 'Detect missing messages and rebuild an order book.' },
      { title: 'C++ Performance Lab', href: performanceLabHref, description: 'Optimize order book updates and compare throughput and p99 latency.' },
    ],
  },
  {
    id: 'trader',
    title: 'Quant Trader',
    icon: ChartCandlestick,
    description: 'Make decisions under uncertainty. Work through probability and expected value, then manage inventory as the market moves.',
    exercises: [
      { title: tradingFundamentalsPlaylist.title, href: tradingFundamentalsPlaylist.href, description: 'Practice odds, expected value, and inventory risk.' },
      { title: 'Market-Making Simulator', href: marketMakingHref, description: 'Set bids and asks through ' + marketRounds + ' rounds, then review fills and P&L.' },
    ],
  },
] as const

const steps = [
  [Compass, 'Pick a skill', 'Follow a learning path, or jump into a coding challenge, trading drill, or market session.'],
  [CodeXml, 'Work through a scenario', 'Run your C++ against test cases, check a drill answer, or post quotes against simulated order flow.'],
  [RotateCcw, 'Review and retry', 'Check the result, revise your approach, and try again. Replay the same market to compare quoting decisions.'],
] as const

const questions = [
  ['Can I practice without an account?', 'Yes. You can solve C++ problems, answer trading drills, and run the simulator as a guest. Signing in syncs C++ drafts and bookmarks and saves your submission history. Guest drafts and trading progress are stored in the browser.'],
  ['Do I need to code to use the Trader path?', 'You can answer the drills and post bids and asks in the simulator directly in your browser. The drills cover probability, expected value, and inventory risk.'],
  ['What experience do I need for the Developer path?', 'Start with the easy problems if you know C++ functions, loops, and vectors. Later exercises cover data structures, execution order, and edge cases. The browser downloads the compiler on the first run.'],
  ['How is my work evaluated?', 'C++ submissions are checked against public and hidden test cases. Trading drills give you feedback on your answer. The simulator reports fills, P&L, inventory, and drawdown, and you can replay the same session with different quotes.'],
] as const

const sampleCandles = [
  { open: 25, close: 39, low: 13, high: 47 },
  { open: 39, close: 32, low: 25, high: 50 },
  { open: 32, close: 54, low: 22, high: 63 },
  { open: 54, close: 66, low: 47, high: 77 },
  { open: 66, close: 51, low: 43, high: 69 },
  { open: 51, close: 62, low: 45, high: 72 },
  { open: 62, close: 80, low: 54, high: 88 },
  { open: 80, close: 73, low: 67, high: 90 },
  { open: 73, close: 87, low: 66, high: 94 },
] as const

function RoleChoices() {
  return <div className={styles.roleChoices}>
    <Link href={quantTraderHref} className={styles.roleChoice} data-role="trader" aria-labelledby="home-trading" aria-describedby="home-trading-topics">
      <div className={styles.roleArtwork} aria-hidden="true">
        <div className={styles.priceChart}>
          {sampleCandles.map(({ open, close, low, high }) => <span className={styles.candle} key={low} data-down={close < open || undefined}>
            <span className={styles.wick} style={{ bottom: low + '%', height: (high - low) + '%' }} />
            <span className={styles.candleBody} style={{ bottom: Math.min(open, close) + '%', height: Math.abs(close - open) + '%' }} />
          </span>)}
        </div>
      </div>
      <div className={styles.choiceCaption}>
        <div>
          <h2 id="home-trading"><ChartCandlestick size={20} aria-hidden="true" /> Trading</h2>
          <p id="home-trading-topics">Probability, expected value, inventory risk, and market making.</p>
        </div>
        <ArrowRight className={styles.choiceArrow} size={21} aria-hidden="true" />
      </div>
    </Link>
    <Link href={pathHref} className={styles.roleChoice} data-role="developer" aria-labelledby="home-development" aria-describedby="home-development-topics">
      <div className={styles.roleArtwork} aria-hidden="true">
        <div className={styles.codeWindow}>
          <div className={styles.codeTab}>feed_recovery.cpp</div>
          <pre><code><span>for</span>{' (auto& msg : feed) {\n  '}<span>if</span>{' (msg.seq != expected)\n    '}<span>return</span>{' expected;\n  ++expected;\n}'}</code></pre>
        </div>
      </div>
      <div className={styles.choiceCaption}>
        <div>
          <h2 id="home-development"><CodeXml size={20} aria-hidden="true" /> Development</h2>
          <p id="home-development-topics">C++20, order books, market data recovery, and latency.</p>
        </div>
        <ArrowRight className={styles.choiceArrow} size={21} aria-hidden="true" />
      </div>
    </Link>
  </div>
}

export default async function Home() {
  await connection()
  const problems = await getCatalog()

  return <>
    <Header problems={problems ?? []} />
    <main>
      <section className={styles.hero} aria-labelledby="home-title">
        <div className={`wrap ${styles.heroLayout}`}>
          <div className={styles.intro}>
            <h1 id="home-title">Practice for quant <span>interviews.</span></h1>
            <p>Build trading systems in C++ or practice pricing, risk, and market making.</p>
          </div>
          <RoleChoices />
        </div>
      </section>
      <section className={`wrap section-pad ${styles.paths}`} aria-labelledby="paths-heading">
        <div className={styles.sectionHeading}>
          <h2 id="paths-heading">Find your next exercise</h2>
          <Link href={learnHref}>View learning paths <ArrowRight size={16} aria-hidden="true" /></Link>
        </div>
        <div className={styles.roleGrid}>
          {roles.map(({ id, title, icon: Icon, description, exercises }) => <article key={id}
            id={id === 'developer' ? 'problems' : undefined} className={styles.role} data-role={id}>
            <div className={styles.roleIntro}>
              <span className={styles.roleIcon}><Icon size={23} aria-hidden="true" /></span>
              <h3>{title}</h3>
              <p>{description}</p>
            </div>
            <ul className={styles.exercises}>
              {exercises.map(exercise => <li key={exercise.href}>
                <Link href={exercise.href}>
                  <div><strong>{exercise.title}</strong><p>{exercise.description}</p></div>
                  <ArrowRight size={18} aria-hidden="true" />
                </Link>
              </li>)}
            </ul>
          </article>)}
        </div>
      </section>
      <section id="how-it-works" className={`wrap section-pad ${styles.how}`} aria-labelledby="how-heading">
        <h2 id="how-heading">How it works</h2>
        <div className={styles.stepGrid}>
          {steps.map(([Icon, title, description]) => <div key={title} className={styles.step}>
            <Icon size={22} aria-hidden="true" />
            <h3>{title}</h3>
            <p>{description}</p>
          </div>)}
        </div>
      </section>
      <section id="faq" className={`wrap section-pad ${styles.faq}`} aria-labelledby="faq-heading">
        <h2 id="faq-heading">Frequently asked questions</h2>
        <div>
          {questions.map(([title, description]) => <details key={title} className={styles.question}>
            <summary>{title}<ChevronDown size={18} aria-hidden="true" /></summary>
            <p>{description}</p>
          </details>)}
        </div>
      </section>
    </main>
    <footer className="border-t border-border">
      <div className={`wrap ${styles.footer}`}>
        <Brand />
        <nav aria-label="Footer navigation"><Link href={learnHref}>Learning paths</Link><Link href="/problems?track=development">C++ problem bank</Link></nav>
      </div>
    </footer>
  </>
}
