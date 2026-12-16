export type WebsiteMode = 'page' | 'links' | 'json'
export type ViewportObservation = { width: number; contentWidth: number; overflow: number }
export type PageReport = {
  version: 1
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
  incomplete?: number
  links?: { path: string; status: number | null }[]
  styles?: number
}
export type DomainRecord = { host: string; name: string; value: string; expires: number }
