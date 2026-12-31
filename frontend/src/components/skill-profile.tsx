'use client'

import { useEffect, useRef } from 'react'
import type { developerRating, skillProfile, traderRating } from '@/lib/dashboard'

const size = 320
const radius = 90
const formatPoints = new Intl.NumberFormat('en-US')

function point(index: number, fraction: number) {
  const angle = (index * Math.PI) / 3 - Math.PI / 2
  return {
    x: size / 2 + Math.cos(angle) * radius * fraction,
    y: size / 2 + Math.sin(angle) * radius * fraction,
  }
}

function Rating({ label, rating }: { label: string; rating: ReturnType<typeof developerRating> }) {
  return <div>
    <dt>{label}</dt>
    <dd className="dash-rating-value">{formatPoints.format(rating.rating)}</dd>
    <dd className="dash-rating-gain" data-positive={rating.gainedThisMonth > 0}>
      +{formatPoints.format(rating.gainedThisMonth)} this month
    </dd>
  </div>
}

export function SkillProfile({ skills, developer, trader, guest }: {
  skills: ReturnType<typeof skillProfile>
  developer: ReturnType<typeof developerRating>
  trader: ReturnType<typeof traderRating>
  guest: boolean
}) {
  const surface = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const context = surface.current?.getContext('2d')
    if (!context) return
    context.setTransform(2, 0, 0, 2, 0, 0)
    context.clearRect(0, 0, size, size)

    function outline(points: ReturnType<typeof point>[]) {
      if (!context) return
      context.beginPath()
      points.forEach(({ x, y }, index) => index === 0 ? context.moveTo(x, y) : context.lineTo(x, y))
      context.closePath()
    }

    context.strokeStyle = '#334a58'
    context.lineWidth = 1
    for (const scale of [0.25, 0.5, 0.75, 1]) {
      outline(skills.map((_, index) => point(index, scale)))
      context.stroke()
    }

    for (const [index] of skills.entries()) {
      const { x, y } = point(index, 1)
      context.beginPath()
      context.moveTo(size / 2, size / 2)
      context.lineTo(x, y)
      context.stroke()
    }

    const measured = skills.map(({ completed, total }, index) => point(index, total ? completed / total : 0))
    outline(measured)
    context.fillStyle = '#67c5ff30'
    context.fill()
    context.lineWidth = 2
    context.strokeStyle = '#67c5ff'
    context.stroke()
    context.fillStyle = '#67c5ff'
    for (const { x, y } of measured) {
      context.beginPath()
      context.arc(x, y, 3.5, 0, Math.PI * 2)
      context.fill()
    }
  }, [skills])

  return <section className="dash-panel dash-profile" aria-labelledby="skill-profile-heading">
    <h2 id="skill-profile-heading">Skill profile</h2>
    <dl className="dash-rating">
      <Rating label="Quant Developer rating" rating={developer} />
      <Rating label="Quant Trader rating" rating={trader} />
    </dl>
    <figure className="skill-radar" aria-label="Exercise completion by skill">
      <canvas ref={surface} width={size * 2} height={size * 2} aria-hidden="true" />
      <dl>
        {skills.map(({ label, completed, total }, index) => {
          const { x, y } = point(index, 1.47)
          return <div key={label} style={{ left: x / size * 100 + '%', top: y / size * 100 + '%' }}>
            <dt>{label}</dt>
            <dd>{completed} / {total}<span className="sr-only"> completed</span></dd>
          </div>
        })}
      </dl>
    </figure>
    <p className="dash-profile-caption">Each axis shows the share of published exercises completed. Some exercises count toward multiple skills.</p>
    <details className="dash-rating-details">
      <summary>How ratings work</summary>
      <p>Both ratings start at 1,000. Your first accepted solution to each published C++ problem earns 25 Developer points for Easy, 40 for Medium, or 60 for Hard.</p>
      <p>Each Trading question earns 25 Trader points the first time your answer is graded correct.</p>
      <p>Monthly gains use grading dates in UTC.{guest && ' Guest results are saved in this browser.'}</p>
    </details>
  </section>
}
