import { hrtInterviewSource, hrtPrepSlugs } from './hrt-prep'

type CompanyTag = {
  company: string
  label: string
  source: string
}

const hrtPrep: CompanyTag = {
  company: 'Hudson River Trading',
  label: 'Hudson River Trading prep',
  source: hrtInterviewSource,
}

// Keys are question-bank slugs. Each label describes the relationship documented by its source.
const questionTags = new Map<string, readonly CompanyTag[]>(hrtPrepSlugs.map(slug => [slug, [hrtPrep]]))

export const companies = [...new Set([...questionTags.values()].flatMap(tags => tags.map(tag => tag.company)))].sort()

export function companyTags(slug: string): readonly CompanyTag[] {
  return questionTags.get(slug) ?? []
}
