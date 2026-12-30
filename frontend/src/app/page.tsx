import Link from 'next/link'
import { connection } from 'next/server'
import { ArrowRight, ChartCandlestick, ChevronDown, CodeXml, Compass, RotateCcw } from 'lucide-react'
import { Brand } from '@/components/brand'
import { Header } from '@/components/catalog'
import { Button } from '@/components/ui/button'
import { learnHref, pathHref } from '@/lib/learning-path'
import { marketRounds, marketView, startMarketSession } from '@/lib/market-making'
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

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

function PracticePreview() {
  const session = startMarketSession()
  const { bids, asks } = marketView(session)
  const maxDepth = Math.max(...[...bids, ...asks].map(level => level.size))
  const quotes = [['Best bid', bids[0].price], ['Mid price', session.mid], ['Best ask', asks[0].price]] as const

  return <div className={styles.preview}>
    <figure className={styles.market}>
      <figcaption className={styles.previewHeading}>
        <span><ChartCandlestick size={17} aria-hidden="true" /> Market-making simulator</span>
        <span className={styles.round}>Round 1 / {marketRounds}</span>
      </figcaption>
      <dl className={styles.quotes}>
        {quotes.map(([label, price]) => <div key={label}>
          <dt>{label}</dt><dd>{usd.format(price / 100)}</dd>
        </div>)}
      </dl>
      <div className={styles.orderBook}>
        <p>Order book depth <span>Shares</span></p>
        <div className={styles.depth}>
          {([['Bids', bids], ['Asks', asks]] as const).map(([side, levels]) => <div key={side}>
            <span>{side}</span>
            {levels.map(level => <div className={styles.depthRow} key={level.price}>
              <span>{usd.format(level.price / 100)}</span>
              <span className={styles.depthTrack} aria-hidden="true"><span style={{ width: level.size / maxDepth * 100 + '%' }} /></span>
              <span>{level.size}</span>
            </div>)}
          </div>)}
        </div>
      </div>
    </figure>
    <figure className={styles.feed}>
      <figcaption className={styles.previewHeading}>
        <span><CodeXml size={17} aria-hidden="true" /> Market data recovery</span>
      </figcaption>
      <ol aria-label="Example message sequence">
        <li>101</li><li>102</li><li className={styles.missing}>103 missing</li><li>104</li>
      </ol>
    </figure>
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
            <p>Debug market data feeds in C++, test your probability skills, or manage risk in a simulated market.</p>
            <div className={styles.heroActions}>
              <Button asChild size="lg"><Link href={pathHref}>Quant Developer <ArrowRight size={16} aria-hidden="true" /></Link></Button>
              <Button asChild size="lg" className={styles.traderAction}><Link href={quantTraderHref}>Quant Trader <ArrowRight size={16} aria-hidden="true" /></Link></Button>
            </div>
            <p className={styles.guestNote}>Start in your browser as a guest.</p>
          </div>
          <PracticePreview />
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
        <nav aria-label="Footer navigation"><Link href={learnHref}>Learning paths</Link><Link href="/problems">C++ problem bank</Link></nav>
      </div>
    </footer>
  </>
}
