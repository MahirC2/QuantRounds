'use client'

import { useEffect, useRef } from 'react'
import { Check } from 'lucide-react'
import type { roadmapFlow } from '@/lib/roadmap-flow'

export function RoadmapChart({ flow, selected, suggested, started, solved, select }: {
  flow: ReturnType<typeof roadmapFlow>
  selected: string
  suggested?: string
  started: boolean
  solved?: ReadonlySet<string>
  select: (id: string) => void
}) {
  const layout = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const chart = layout.current
    const surface = canvas.current
    const context = surface?.getContext('2d')
    if (!chart || !surface || !context) return

    const elements = [...chart.querySelectorAll<HTMLButtonElement>('[data-roadmap-stage]')]
    function draw() {
      if (!chart || !surface || !context) return
      const bounds = chart.getBoundingClientRect()
      const scale = window.devicePixelRatio || 1
      surface.width = Math.round(bounds.width * scale)
      surface.height = Math.round(bounds.height * scale)
      context.setTransform(scale, 0, 0, scale, 0, 0)
      context.lineWidth = 1.6
      const positions = new Map(elements.map(element => [element.dataset.roadmapStage, element.getBoundingClientRect()]))
      const colors = getComputedStyle(chart)
      for (const [from, to] of flow.edges) {
        const start = positions.get(from)
        const end = positions.get(to)
        if (!start || !end) continue
        const x1 = start.left + start.width / 2 - bounds.left
        const y1 = start.bottom - bounds.top + 2
        const x2 = end.left + end.width / 2 - bounds.left
        const y2 = end.top - bounds.top - 4
        const bend = (y2 - y1) * 0.45
        const color = colors.getPropertyValue(to === selected ? '--roadmap-active-edge' : '--roadmap-edge').trim()

        context.strokeStyle = color
        context.fillStyle = color
        context.beginPath()
        context.moveTo(x1, y1)
        context.bezierCurveTo(x1, y1 + bend, x2, y2 - bend, x2, y2 - 5)
        context.stroke()
        context.beginPath()
        context.moveTo(x2 - 4, y2 - 7)
        context.lineTo(x2, y2)
        context.lineTo(x2 + 4, y2 - 7)
        context.closePath()
        context.fill()
      }
    }

    const observer = new ResizeObserver(draw)
    observer.observe(chart)
    elements.forEach(element => observer.observe(element))
    draw()
    return () => observer.disconnect()
  }, [flow, selected])

  return <div className="roadmap-chart" id="roadmap-flowchart" ref={layout}>
    <canvas ref={canvas} aria-hidden="true" />
    {flow.nodes.map(({ stage, column, row }) => {
      const count = stage.exercises.filter(exercise => solved?.has(exercise.slug)).length
      const isSuggested = stage.id === suggested
      const complete = count === stage.exercises.length
      return <button key={stage.id} type="button" className="roadmap-node"
        data-roadmap-stage={stage.id} data-suggested={isSuggested || undefined}
        style={{ gridColumn: column, gridRow: row }}
        aria-pressed={stage.id === selected} aria-controls="roadmap-topic" onClick={() => select(stage.id)}>
        {isSuggested && <span className="roadmap-node-direction">{started ? 'Up next' : 'Start here'}</span>}
        <strong>{stage.title}</strong>
        <span className="roadmap-node-count">
          {complete && <Check size={13} aria-label="Completed" />}
          {solved ? `${count} / ${stage.exercises.length}` : stage.exercises.length + ' exercises'}
        </span>
      </button>
    })}
  </div>
}
