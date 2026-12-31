export const difficulties = ['Easy', 'Medium', 'Hard'] as const

export type ProblemSummary = {
  position?: number
  slug: string
  title: string
  summary: string
  topic: string
  difficulty: typeof difficulties[number]
  caseCount: number
}

export type ProblemContent = Omit<ProblemSummary, 'caseCount'> & {
  description: string[]
  constraints: string[]
  hint: string
  starter: string
  reference: string
  explanation: string
  functionName: string
  cases: { input: string; expected: string }[]
}

export type Problem = Omit<ProblemContent, 'functionName' | 'cases'> & {
  cases: { input: string; expression: string; expected: string }[]
}

export function toSummary({ position, slug, title, summary, topic, difficulty, cases }: ProblemContent): ProblemSummary {
  return { position, slug, title, summary, topic, difficulty, caseCount: cases.length }
}

// Both the displayed inputs and the C++ harness come from the same public examples.
export function toProblem(content: ProblemContent): Problem {
  const { position, slug, title, summary, topic, difficulty, description, constraints, hint,
    starter, reference, explanation, functionName } = content
  if (!/^[a-zA-Z]\w*$/.test(functionName) || !content.cases.length) {
    throw new Error('Invalid practice function')
  }
  const cases = content.cases.map(({ input, expected }) => {
    if (!/^[-\d,[\] ]+$/.test(input) || !/^-?\d+$/.test(expected)) {
      throw new Error('Expected integer arguments and output')
    }
    const expression = `${functionName}(${input.replaceAll('[', '{').replaceAll(']', '}')})`
    return { input, expected, expression }
  })
  return { position, slug, title, summary, topic, difficulty, description, constraints, hint,
    starter, reference, explanation, cases }
}
