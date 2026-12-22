# ENSAY Connect

Open **Mission Control → What should we test?**. Paste the public address a visitor sees. Choose **Page review** and press **Start inspection**. A bare domain gets HTTPS automatically. If the link contains tracking or a fragment, **Use clean URL** drops it locally. Check the resulting address before starting. Nothing is fetched as you type.

For a Shopify storefront use the final public customer-facing URL. This path needs no account, domain challenge, CLI, editor, local copy or Shopify token. If the store redirects to a different domain, open it in your browser and enter the final public address. A store password, sign-in page, rate limit or access denial is a stopping point. Do not attempt to work around it. Live Shopify compatibility remains unverified.

![First screen in Chromium](screenshots/connect.png)

## Offline visitors

Auto uses up to three isolated browser pages on one offline reconstruction. Select Low power to serialize the work, or Off to skip it. Select an observation for the sample count and guidance. An app upload may contain one exported index.html in a root, one wrapper folder, or a dist, out or build directory. Liquid templates need Shopify rendering. A recognized theme ZIP returns only an inventory. [Limits and examples](V2.md).

## Pick a question

During a review the local server reports the active stage and elapsed time. The 30-second budget is a deadline. It does not estimate remaining time. A 200 response can still be a password gate or a JavaScript shell. ENSAY stops on common access prompts, empty static content and known loading screens. These text and markup heuristics can miss custom prompts or reject a public page containing a login form. A limited result needs manual review. No interactions are attempted.

Expand a width to see the measured viewport and document sizes. Expand a rule to read the reason, count, rule ID and next step. A static finding may reflect missing styles or scripts. **Run again** starts another measurement without declaring a repair.

| Mode | What gets measured | What remains unknown |
| --- | --- | --- |
| Page review | HTTP status, bytes, first headers, transfer time, horizontal overflow at 390 and 1280 px, ten selected axe rules at 1280 px | JavaScript behavior, external assets, actual device experience, full accessibility, Core Web Vitals |
| Page + links | Same review plus up to four eligible same-origin content links using HEAD. 404 and 410 are flagged. Other non-successes are unconfirmed | Untested paths, redirect destinations and differences between HEAD and GET. Confirm in your browser before editing |
| Public JSON | One user-selected public response, JSON validity, top-level shape and entry count | Authentication, schema correctness, endpoint discovery, business logic and mutations |

First headers and document time each start before DNS and TLS for the final request. They overlap. They exclude rendering, earlier redirects and additional requests. Compare only under similar conditions. The layout view measures a static reconstruction with inline styles and up to two same-origin stylesheets. Missing assets may create or conceal problems. A page can look empty if JavaScript builds its content.

**Save report** exports version 1 JSON with the final domain, time, mode, response metrics and applicable rule counts, layout widths and sampled paths. Review paths for private information before sharing. The original page and JSON values are excluded. The inspection is transient. Save before clearing, reloading or closing the window. The five latest reports per project are available in Run history during the current session. The server can explain only its most recent inspection. New run uses the selected target, including the exact ZIP during this session. A checked Remember domain box saves the selected public root origin after successful inspection. This report cannot authorize a project, verify a deployment or satisfy a Release Gate.

After a change you reviewed and applied separately, **Recheck** repeats the current mode. Previous accessibility rules can pass only if the same final page explicitly passes that rule. A removed image can make a rule inapplicable. That outcome stays unconfirmed. A different final URL, redirect count, mode, script presence, stylesheet counts, viewport set or server restart also prevents confirmation. Limited results are ineligible. The rule-level comparison cannot identify an individual DOM element or prove identical page content. The report uses a process-keyed identifier for the page and includes only the previous observation time and rule outcomes for the comparison. A pass cannot prove what caused the change.

**Controlled example** · Real Chromium rendering of a synthetic document and substituted DNS and HTTPS responses. The fixture has a 550 px minimum width, a missing language and image description, and one archived link. The 405 response stays unconfirmed.

![Review of the controlled storefront](screenshots/connect-report.png)

[Mobile entry](screenshots/connect-mobile.png) · [Mobile results](screenshots/connect-report-mobile.png)

## Optional connections

- **Shopify & GitHub** reads selected provider metadata once. See [access, disconnect and revocation](PROVIDERS.md). A shop result can populate the public address. It takes another explicit click to inspect it. No automatic theme, repository or DNS changes.
- **WordPress** uses Page review or an explicitly selected public REST address such as the site's /wp-json/ index in Public JSON mode. See [WordPress authentication](https://developer.wordpress.org/rest-api/using-the-rest-api/authentication/). A namespace or markup hint can be wrong. No admin session is used.
- **Custom APIs** must expose a public, side-effect-free HTTPS GET without parameters or credentials. Do not paste private, signed or one-time links.
- **Review a fix** accepts a local HTML file you control. [Review the proposed diff and repeat the same source assertion](DIRECT_FIX.md). The original file stays untouched. Recheck the served page after a separate authorized deployment.
- **Connect local app** is the advanced [isolated test workflow](LOCAL_APPS.md). Only that workflow needs a development server and a marker for a user project. The offline Orbit demo still works without either.

## Optional DNS proof

1. Enter the exact host. Select **Verify domain → Create TXT instructions**. For GoDaddy, set the domain shown in its DNS manager. Use the calculated relative host if the panel appends the domain. Copy the TXT value exactly. This step has no effect on API sign-in.
2. At the DNS host create one TXT record. For example, a host field relative to example.com takes `_ensay` for the apex or `_ensay.www` for www.example.com. If the provider wants an absolute name, copy the entire name. Keep unrelated records intact.
3. Paste the verification value, accept the default TTL, save and select **Check TXT record**. Use [GoDaddy](https://www.godaddy.com/help/add-a-txt-record-19232), [Cloudflare](https://developers.cloudflare.com/dns/manage-dns-records/how-to/create-dns-records/) or [Shopify](https://help.shopify.com/en/manual/domains/managing-domains/edit-dns-settings) instructions for the actual DNS host.
4. A match consumes the challenge. Remove your temporary TXT record at the provider. **Forget record** only clears the local challenge. The latest challenge supersedes previous ones and expires after 30 minutes. If propagation takes longer, replace only your challenge and try again.

A match records an observation through the configured resolver at that time. It grants no source access, testing permissions or automated DNS control. This works with any provider supporting TXT. [GoDaddy API eligibility](https://developer.godaddy.com/getstarted) varies by account. A [Cloudflare record listing](https://developers.cloudflare.com/api/resources/dns/subresources/records/methods/list/) needs provider access. Public TXT lookup avoids handing ENSAY a DNS credential. Native DNS account management is unsupported.

## Limits and troubleshooting

- Use a normal HTTPS domain on port 443 with public IPv4 service. IP literals, private answers, encoded paths, queries, fragments and common account, action or checkout paths are blocked. An IPv6-only host, a proxy-only network, forced compressed transfer or a large response can prevent a check.
- Two redirects maximum, limited to the initial domain and its www counterpart. Nine total requests maximum per inspection. A read is bounded to 7.5 seconds after DNS. The job deadline is 30 seconds. Six inspection or TXT lookup attempts per rolling minute. Stop cancels outstanding work. Requests already delivered cannot be recalled.
- The destination and DNS resolver can observe normal connection metadata. Public inspection uses the network. The offline demo stays local. See [trust boundaries](THREAT_MODEL.md).
- For reproducible local checks see [testing](TESTING.md). Native Windows Connect, live DNS and provider sandbox trials are pending. Do not use a live payment flow, change store permissions or disable browser protections to run the examples.
