import type { Swarm } from './swarm.ts'
export type WebsiteMode = 'page' | 'links' | 'json'
export type InspectionProgress = { stage: string; elapsedMs: number; swarm?: Swarm }
export type ViewportObservation = { width: number; contentWidth: number; overflow: number }
export const themeFiles = [
  'layout/theme.liquid',
  'templates/index',
  'templates/product',
  'templates/cart',
  'config/settings_schema.json',
] as const
export type ThemeInventory = {
  files: number
  sections: number
  entries: { path: (typeof themeFiles)[number]; present: boolean }[]
}
export type PageReport = {
  theme?: ThemeInventory
  version: 1
  inspectionId?: string
  swarm?: Swarm
  source?: 'archive'
  mode: WebsiteMode
  domain: string
  status: number
  created: number
  bytes: number
  redirects: number
  requests: number
  headersMs: number
  durationMs: number
  platform?: 'Shopify' | 'WordPress'
  json?: { shape: 'object' | 'array' | 'scalar'; entries: number }
  layout?: ViewportObservation[]
  issues?: { id: string; help: string; impact: string; nodes: number }[]
  pageId?: string
  passed?: string[]
  comparison?: {
    previous: number
    comparable: boolean
    rules: { id: string; outcome: 'Unconfirmed' | 'Still observed' | 'Passed on recheck' }[]
  }
  incomplete?: number
  links?: { path: string; status: number | null }[]
  styles?: number
  declaredStyles?: number
  limited?: boolean
  linkStop?: number
  scriptsExcluded?: boolean
  evaluatedRules?: number
}
export type DomainRecord = { host: string; name: string; value: string; expires: number }

// A removed element or a missing result can make a violation disappear without a passing check.
export function recheck(previous: PageReport, next: PageReport): PageReport {
  if (!previous.issues?.length || previous.mode === 'json') return next
  const comparable =
    !!previous.pageId &&
    previous.pageId === next.pageId &&
    previous.domain === next.domain &&
    previous.mode === next.mode &&
    !previous.limited &&
    !next.limited &&
    previous.styles === next.styles &&
    previous.declaredStyles === next.declaredStyles &&
    previous.scriptsExcluded === next.scriptsExcluded &&
    previous.redirects === next.redirects &&
    previous.layout?.map((v) => v.width).join() === next.layout?.map((v) => v.width).join()
  return {
    ...next,
    comparison: {
      previous: previous.created,
      comparable,
      rules: previous.issues.map(({ id }) => ({
        id,
        outcome: !comparable
          ? 'Unconfirmed'
          : next.issues?.some((issue) => issue.id === id)
            ? 'Still observed'
            : next.passed?.includes(id)
              ? 'Passed on recheck'
              : 'Unconfirmed',
      })),
    },
  }
}
