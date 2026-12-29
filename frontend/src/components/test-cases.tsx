import type { ReactNode } from 'react'
import { Check, CircleCheck, CloudUpload, FlaskConical, LoaderCircle, X } from 'lucide-react'
import type { Problem } from '@/lib/problems'

type Props = {
  cases: Problem['cases']
  status: string
  outputs?: string[]
  error?: string
  selected: number
  select: (i: number) => void
  showSubmission: boolean
  setPanel: (panel: 'tests' | 'submission') => void
  children: ReactNode
}

export function TestCases({ cases, status, outputs, error, selected, select, showSubmission, setPanel, children }: Props) {
  const passed = cases.map(({ expected }, i) => outputs?.[i] === expected)
  const count = passed.filter(Boolean).length
  const allPassed = count === cases.length

  return <section id="test-cases" aria-label="Test cases and submission" className="panel cases">
    <div className="panel-bar">
      <button aria-pressed={!showSubmission} onClick={() => setPanel('tests')}><FlaskConical size={16} /> Test cases</button>
      <button aria-pressed={showSubmission} onClick={() => setPanel('submission')}><CloudUpload size={16}/> Submission</button>
      {!showSubmission && <div className="test-status ml-auto flex items-center gap-2 text-[13px]" role="status">
        {status ? <><LoaderCircle size={15} className="animate-spin text-primary" /> {status}</>
          : error ? <span className="failure">Run failed</span>
          : outputs && <span className={allPassed ? 'success' : 'failure'}>
            {allPassed && <CircleCheck size={15}/>} {count} / {cases.length} passed
          </span>}
      </div>}
    </div>
    {showSubmission ? children : <div className="case-body" key={error ? 'diagnostics' : 'examples'}>
      {error ? <pre className="whitespace-pre-wrap text-[#ffaba1]">{error}</pre> : <>
        <div className="case-picker" role="group" aria-label="Choose a test case">
          {cases.map((test, i) =>
            <button key={test.input} aria-pressed={selected === i} onClick={() => select(i)}
              aria-label={'Case ' + (i + 1) + (outputs ? (passed[i] ? ', passed' : ', failed') : '')}>
              {outputs && (passed[i] ? <Check className="success" size={14} /> : <X className="failure" size={14} />)}
              Case {i + 1}
            </button>)}
        </div>
        <dl>
          <div><dt>Input</dt><dd>{cases[selected].input}</dd></div>
          <div><dt>Expected</dt><dd>{cases[selected].expected}</dd></div>
          {outputs && <div><dt>Your output</dt><dd className={passed[selected] ? 'success' : 'failure'}>{outputs[selected] || '(empty)'}</dd></div>}
        </dl>
      </>}
    </div>}
  </section>
}
