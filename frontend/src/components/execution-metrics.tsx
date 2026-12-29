import { MemoryStick, Timer } from 'lucide-react'
import { hasMetrics, type Submission } from '@/lib/submissions'

const format = new Intl.NumberFormat('en', { maximumFractionDigits: 3 })

export function ExecutionMetrics({ view, compact = false }: { view: Submission; compact?: boolean }) {
  if (!hasMetrics(view)) return null
  const label = compact ? 'sr-only' : 'text-muted-foreground'
  return <div className={compact ? 'flex flex-wrap gap-x-3 gap-y-1' : 'mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px]'}
    title="CPU time and peak memory for the entire test run">
    {view.timeMs !== undefined && <span className="inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums">
      <Timer size={14} aria-hidden="true" className="text-muted-foreground" />
      <span className={label}>CPU time</span> {format.format(view.timeMs)} ms
    </span>}
    {view.memoryKiB !== undefined && <span className="inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums">
      <MemoryStick size={15} aria-hidden="true" className="text-muted-foreground" />
      <span className={label}>Peak memory</span> {format.format(view.memoryKiB)} KiB
    </span>}
    <span className={compact ? 'sr-only' : 'basis-full text-xs text-muted-foreground'}>Measured across the entire test run.</span>
  </div>
}
