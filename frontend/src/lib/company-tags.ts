import { hrtInterviewSource, hrtPrepSlugs } from './hrt-prep'

type CompanyTag = {
  company: string
  label: string
  source: string
  context: string
}

const hrtPrep: CompanyTag = {
  company: 'Hudson River Trading',
  label: 'Hudson River Trading prep',
  source: hrtInterviewSource,
  context: 'Practice for topics covered in Hudson River Trading’s public interview guide.',
}

// Keys are question-bank slugs. Each label describes the relationship documented by its source.
const questionTags = new Map<string, readonly CompanyTag[]>(hrtPrepSlugs.map(slug => [slug, [hrtPrep]]))
questionTags.set('bounded-memoization', [{
  company: 'Jane Street',
  label: 'Jane Street · Published example',
  source: 'https://blog.janestreet.com/what-a-jane-street-dev-interview-is-like/',
  context: 'An original coding drill based on the memoization and eviction stages in Jane Street’s published interview walkthrough.',
}])
questionTags.set('median-of-a-growing-stream', [{
  company: 'Citadel',
  label: 'Citadel · Candidate report',
  source: 'https://leetcode.com/discuss/post/6972253/citadel-nxt-first-interview-experience-b-6w1v/',
  context: 'An original coding drill based on a running-median question publicly reported by a Citadel NXT candidate.',
}])

export const companies = [...new Set([...questionTags.values()].flatMap(tags => tags.map(tag => tag.company)))].sort()

export function companyTags(slug: string): readonly CompanyTag[] {
  return questionTags.get(slug) ?? []
}
