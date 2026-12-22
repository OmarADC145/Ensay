// Only these display facts may cross from the provider adapters to the dashboard.
export type ProviderInfo =
  | { provider: 'github'; repository: string; private: boolean; archived: boolean }
  | { provider: 'shopify'; shop: string; domain: string }
