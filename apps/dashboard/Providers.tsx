import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, ArrowUpRight, Unplug } from 'lucide-react'
import type { ProviderInfo } from '../../packages/protocol/providers.ts'
import { api } from './common.tsx'
import './Providers.css'

export default function Providers({ onSite }: { onSite?: (url: string) => void } = {}) {
  const [provider, choose] = useState<ProviderInfo['provider']>('shopify')
  const [authenticated, authenticate] = useState(false)
  const [error, warn] = useState('')
  const [info, setInfo] = useState<ProviderInfo>()
  const [busy, setBusy] = useState(false)
  const secret = useRef<HTMLInputElement>(null)
  const target = useRef<HTMLInputElement>(null)
  const request = useRef<AbortController | null>(null)
  const shop = provider === 'shopify'
  const tokenRequired = shop || authenticated
  function clear() {
    request.current?.abort()
    request.current = null
    if (secret.current) secret.current.value = ''
    if (target.current) target.current.value = ''
    warn('')
    setInfo(undefined)
    setBusy(false)
    authenticate(false)
  }
  useEffect(() => () => request.current?.abort(), [])
  async function connect() {
    if (request.current) return
    const name = target.current?.value.trim()
    if (!name) {
      warn(
        shop ? 'Enter your permanent myshopify.com address.' : 'Enter a repository as owner/name.',
      )
      return
    }
    const token = secret.current?.value.trim()
    if (secret.current) secret.current.value = ''
    if (tokenRequired && !token) {
      warn('Enter your temporary access token.')
      return
    }
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    warn('')
    try {
      const data = await api<ProviderInfo>(
        'providers/read',
        'POST',
        { provider, target: name, token },
        controller.signal,
      )
      if (!controller.signal.aborted) setInfo(data)
    } catch (e) {
      if (!controller.signal.aborted) {
        const message = e instanceof Error ? e.message : ''
        warn(
          message === 'Invalid target.'
            ? shop
              ? 'Use the permanent name.myshopify.com address without a path.'
              : 'Use owner/repository or the HTTPS GitHub repository URL.'
            : message === 'Invalid token.'
              ? shop
                ? 'Use a supported Shopify Admin API access token.'
                : 'Use a fine-grained GitHub token.'
              : 'Could not confirm access. Check your address, token expiration, permissions and internet connection.',
        )
      }
    } finally {
      if (request.current === controller) {
        request.current = null
        setBusy(false)
      }
    }
  }
  return (
    <section className="ensay-providers" aria-label="Provider access">
      <div className="kicker">Experimental · Read-only metadata</div>
      {!info ? (
        <>
          <p>
            Inspect a public storefront above with no account. Use this one-time connection only to
            confirm provider information. Live accounts have not been qualified. This cannot read
            source files, edit a theme or publish changes.
          </p>
          <label>
            Provider
            <select
              disabled={busy}
              value={provider}
              onChange={(e) => {
                clear()
                choose(e.target.value === 'github' ? 'github' : 'shopify')
              }}
            >
              <option value="shopify">Shopify Admin API</option>
              <option value="github">GitHub repository</option>
            </select>
          </label>
          <label>
            {shop ? 'Permanent shop domain' : 'GitHub repository'}
            <input
              ref={target}
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="none"
              maxLength={180}
              disabled={busy}
              placeholder={shop ? 'name.myshopify.com' : 'owner/repository'}
            />
          </label>
          {!shop && (
            <label className="ep-private">
              <input
                type="checkbox"
                checked={authenticated}
                disabled={busy}
                onChange={(e) => {
                  warn('')
                  authenticate(e.target.checked)
                }}
              />
              Use a token for a private repository
            </label>
          )}
          {tokenRequired && (
            <>
              <label>
                {shop ? 'Admin API access token' : 'Fine-grained access token'}
                <input
                  ref={secret}
                  type="password"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={256}
                  disabled={busy}
                />
              </label>
              <p>
                {shop
                  ? 'Use an existing authorized app token for this shop. Never enter a client secret. Only the permanent and primary domains are requested.'
                  : 'Choose a short expiry and one repository with Metadata read permission only.'}{' '}
                The token goes through your local server to {shop ? 'Shopify' : 'GitHub'} for one
                request. ENSAY does not save it.
              </p>
            </>
          )}
          <div className="row wrap">
            {busy ? (
              <button type="button" className="btn" onClick={clear}>
                Cancel request
              </button>
            ) : (
              <button type="button" className="btn" onClick={() => void connect()}>
                {shop ? 'Read shop domains' : 'Read repository metadata'}
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          <div role="status" className="ep-facts">
            <strong>
              <CheckCircle2 size={16} />
              Metadata received
            </strong>
            {info.provider === 'shopify' ? (
              <p>
                {info.shop} · Primary domain <code>{info.domain}</code>
              </p>
            ) : (
              <p>
                {info.repository} · {info.private ? 'Private' : 'Public'} ·{' '}
                {info.archived ? 'Archived' : 'Not archived'}
              </p>
            )}
          </div>
          <div className="row wrap">
            {info.provider === 'shopify' && onSite && (
              <button
                type="button"
                className="btn"
                onClick={() => onSite('https://' + info.domain + '/')}
              >
                Use storefront URL
              </button>
            )}
            <button type="button" className="btn" onClick={clear}>
              <Unplug />
              Disconnect
            </button>
          </div>
          <p>
            Disconnect clears this result. Access is never renewed automatically. Revoke the token
            separately at the provider.
          </p>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {tokenRequired && (
        <a
          href={
            shop
              ? 'https://help.shopify.com/en/manual/apps/uninstalling-apps'
              : 'https://github.com/settings/personal-access-tokens'
          }
          target="_blank"
          rel="noopener noreferrer"
        >
          {shop ? 'Review Shopify app removal' : 'Manage GitHub tokens'} <ArrowUpRight size={14} />
        </a>
      )}
    </section>
  )
}
