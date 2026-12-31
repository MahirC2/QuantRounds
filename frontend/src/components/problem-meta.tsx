import { Bookmark } from 'lucide-react'
import { questionNumber } from '@/lib/question-number'
import type { Problem } from '@/lib/problems'

export function QuestionNumber({ track = 'development', position }: { track?: 'development' | 'trading'; position?: number }) {
  const number = questionNumber(track, position)
  return number ? <span className="question-number">{number}</span> : null
}

export function Difficulty({ level }: { level: Problem['difficulty'] }) {
  return <span className="difficulty" data-level={level}>
    <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true">
      <rect x="1" y="8" width="3" height="5" rx=".8" />
      <rect x="5.5" y="5" width="3" height="8" rx=".8" opacity={level === 'Easy' ? 0.3 : 1} />
      <rect x="10" y="1" width="3" height="12" rx=".8" opacity={level === 'Hard' ? 1 : 0.3} />
    </svg>{level}
  </span>
}

export function SaveButton({ title, saved, toggleSaved }:
  { title: string; saved: boolean; toggleSaved: () => void }) {
  return <button onClick={toggleSaved} aria-pressed={saved} aria-label={'Save ' + title}
    title={saved ? 'Remove from saved' : 'Save problem'}
    className="relative z-10 grid size-9 place-items-center rounded-lg text-[#89949f] transition-colors hover:bg-white/6 hover:text-white aria-pressed:text-primary">
    <Bookmark size={18} strokeWidth={1.7} fill={saved ? 'currentColor' : 'none'} />
  </button>
}
