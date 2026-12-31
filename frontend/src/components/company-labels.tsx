import { companyTags } from '@/lib/company-tags'

export function CompanyLabels({ slug, linkToSource = false }: { slug: string; linkToSource?: boolean }) {
  const tags = companyTags(slug)
  if (!tags.length) return null
  const badge = 'inline-flex rounded border border-slate-600/60 bg-slate-800/50 px-1.5 py-0.5 text-[11px] font-medium text-slate-300'
  return <div className="flex flex-wrap gap-1.5">
    {tags.map(({ company, label, source, context }) => linkToSource
      ? <a key={company} href={source} target="_blank" rel="noreferrer" className={badge + ' hover:underline'} title={context}
        aria-label={label + ' source (opens in new tab)'}>{label}</a>
      : <span key={company} className={badge} title={context}>{label}</span>)}
  </div>
}
