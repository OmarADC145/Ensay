# Optional provider reads

**EXPERIMENTAL** · Use the ordinary website field for public pages. Paste the public storefront address directly. You do not need an Admin API token, a development store, a DNS record, Shopify CLI or a code editor for that path. Password-protected storefronts and authenticated areas remain out of scope.

The optional provider panel reads account metadata once. It has no code, theme, payment or deployment operations. Use a trusted computer and an existing account. ENSAY does not register an app, create a subscription, renew an access token, change DNS or enable billing.

For public page review, WordPress, JSON endpoints and manual GoDaddy, Shopify or Cloudflare TXT proof, see [Connect](CONNECT.md).

## Shopify

Use the permanent single-label `name.myshopify.com` address, even if customers see a custom domain. Supply a current Admin API access token from an app authorized on that exact shop. Do not paste a password, app secret, API key, refresh token, Storefront token or broad production credential. Use a dedicated, least-privileged development app. If that is unavailable, stay with public inspection.

The reader accepts supported Shopify access token formats with `shpat_`, `shpca_` or `shpua_` prefixes. It sends a single [Admin GraphQL 2026-07](https://shopify.dev/docs/api/admin-graphql/2026-07) POST to the permanent HTTPS shop host. The only operation is a [shop query](https://shopify.dev/docs/api/admin-graphql/2026-07/queries/shop) for myshopifyDomain and primaryDomain.host. The returned permanent domain must match the request. The metadata cannot establish DNS control, theme access or storefront behavior. A returned public URL still goes through normal inspection checks.

Shopify documents a [client credentials grant](https://shopify.dev/docs/apps/build/authentication-authorization/client-credentials-grant) for eligible apps and stores within the same organization. Its access tokens expire after 24 hours. ENSAY does not perform this grant or request client secrets. Token shape and scope requirements can change. If the reader cannot recognize a token, do not broaden permissions.

## GitHub

Enter an owner/repository name or its plain HTTPS GitHub URL. Public metadata requires no token. For private access choose an expiring [fine-grained personal access token](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens) scoped to exactly one repository with **Metadata · Read-only**. The server calls [Get a repository](https://docs.github.com/en/rest/repos/repos#get-a-repository) on api.github.com and returns the normalized repository name, private flag and archived flag. It never reads contents, follows a rename redirect or creates a branch. Classic tokens and GitHub Enterprise hosts are unsupported.

## Disconnect and revoke

The local panel clears the password field on submission. The server holds the token in process memory for that request only. It writes no provider session, token or response to SQLite, evidence, model inputs or application logs. Browser tools, clipboard history, malicious extensions and privileged local processes can observe sensitive values. No guarantee of memory erasure is made. Do not record a session while entering credentials.

**Disconnect** forgets the displayed result. **Cancel request** stops waiting and interrupts the local operation. Requests already delivered to a provider cannot be recalled. To revoke a GitHub token, delete it in [token settings](https://github.com/settings/personal-access-tokens). For Shopify use the issuer's token controls. If necessary review the consequences of [uninstalling the dedicated app](https://help.shopify.com/en/manual/apps/uninstalling-apps) with the shop owner first. Disconnect does not revoke the provider grant.

## Verification and boundaries

Run `node --test tests/providers.test.ts`. Three local tests intercept DNS and HTTPS, exercise the HTTP adapter through loopback, and check explicit hosts, credential separation, output filtering, rejected private destinations, redirects, response limits, cancellation and single-flight behavior. The implementation pins the validated public IPv4 address, preserves HTTPS hostname verification and limits each provider read to eight seconds and 64 KiB. It ignores proxy configuration and sends no credentials to returned links. No provider sandbox or live credential was used. Compatibility with real accounts remains unverified.

For a separate acceptance trial use only an approved sandbox and synthetic data. Compare the returned identity with the provider's own interface. Disconnect, revoke access through the provider, confirm a fresh request is denied, then remove any test artifacts. Never include credentials or response bodies in issues.
