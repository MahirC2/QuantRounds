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
  submission?: {
    visible: boolean
    select: (panel: 'tests' | 'submission') => void
    content: ReactNode
  }
}

export function TestCases({ cases, status, outputs, error, selected, select, submission }: Props) {
  const passed = cases.map(({ expected }, i) => outputs?.[i] === expected)
  const count = passed.filter(Boolean).length
  const allPassed = count === cases.length

  return <section id="test-cases" aria-label={submission ? 'Test cases and submission' : 'Public test cases'} className="panel cases">
    <div className="panel-bar">
      {submission ? <>
        <button aria-pressed={!submission.visible} onClick={() => submission.select('tests')}><FlaskConical size={16} /> Test cases</button>
        <button aria-pressed={submission.visible} onClick={() => submission.select('submission')}><CloudUpload size={16}/> Submission</button>
      </> : <h2><FlaskConical size={16} /> Public test cases</h2>}
      {!submission?.visible && <div className="test-status ml-auto flex items-center gap-2 text-[13px]" role="status">
        {status ? <><LoaderCircle size={15} className="animate-spin text-primary" /> {status}</>
          : error ? <span className="failure">Run failed</span>
          : outputs && <span className={allPassed ? 'success' : 'failure'}>
            {allPassed && <CircleCheck size={15}/>} {count} / {cases.length} passed
          </span>}
      </div>}
    </div>
    {submission?.visible ? submission.content : <div className="case-body" key={error ? 'diagnostics' : 'examples'}>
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
