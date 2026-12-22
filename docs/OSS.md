# Open-source adoption

The first contribution worth earning is a reproducible report from someone who ran ENSAY locally. Help that person show the failing assertion, the smallest safe scenario that reaches it, the affected environment and the observed result after a change.

## A sustainable public workflow

1. Ship tagged source with a lockfile, browser setup, test commands and known limitations. Keep required services and telemetry out of the installation path. Use the community repository for review and distribution.
2. Publish a short demonstration with synthetic inputs. Ask contributors to review evidence locally before sharing. Request the smallest relevant, sanitized excerpt by default. Use the [security policy](../SECURITY.md) for sensitive reports.
3. Label narrowly scoped contributions with a fixture, expected outcome, test command and owner for review. Good starter tasks include a locale-specific price display fixture, a keyboard-only regression and an example showing why an interrupted run is inconclusive.
4. Turn confirmed reports into paired regression cases. Publish raw counts of passes, failures and inconclusive runs with the test revision and environment. Explain any excluded cases. Keep issue triage and release notes public where appropriate.
5. Measure adoption through voluntary reports, independent reproductions, repeat contributors and downstream integrations. Record permission before quoting anyone. Avoid tracking pixels, forced sign-ins, artificial stars and claims about active users based on download counts.

[GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) lists standard GitHub-hosted runners for public repositories as free. Larger runners and storage have their own billing rules. Keep local checks first-class, use standard public runners for hosted CI, avoid uploading evidence and check current allowances before changing runner classes, storage or visibility. No maintainer-funded inference or backend is part of this strategy.

## Codex for Open Source

Reviewed on **2026-12-14** against OpenAI’s [program overview](https://developers.openai.com/community/codex-for-oss), [application form and FAQ](https://openai.com/form/codex-for-oss/) and [program terms, §§1–9](https://developers.openai.com/codex/codex-for-oss-terms). Recheck all three before applying. No application or nomination has been submitted as part of this work.

| Question | What the official material says |
| --- | --- |
| Who can apply? | A valid ChatGPT account and accurate, complete information are required. The form targets primary or core maintainers of active open-source projects. The FAQ allows nominations. The form requests first and last name, the email associated with the ChatGPT account, a public GitHub profile, a public repository URL and maintainer role. |
| How are decisions made? | OpenAI reviews applications on a rolling basis and contacts selected applicants by email. Review considers usage, ecosystem importance, active maintenance, role or permissions and program capacity. Examples include reviews, triage and managing releases. These sources give no numerical minimum star count. OpenAI may verify identity, affiliation, control and permissions. |
| What may be available? | The overview advertises six months of ChatGPT Pro with Codex, possible API credits for eligible maintainer workflows and conditional Codex Security access. The terms leave scope, duration, timing and selection to OpenAI. Security access is assessed case by case for eligible maintainers with write access. Extra checks or terms can apply. |
| What commitments apply? | Submission or acceptance indicates agreement to the terms. Benefits are generally personal, limited and non-transferable. Use only authorized repositories and workflows. Avoid confidential submissions. Local taxes and restrictions can apply. The program can change or end. |

ENSAY should consider applying only with the maintainer’s express authorization and genuine evidence of utility. Gather links to independent adoption, substantive PR reviews, issues resolved and releases maintained over time. Describe one bounded workflow that would benefit, such as summarizing public regression reports for human review. Do not send private capsules or rely on approval, free credits or a future subscription to operate ENSAY.

## Working application notes · unpublished

ENSAY is maintained in OmarADC145/Ensay under Apache-2.0. It provides a local Chromium lab, synthetic applications, machine-readable regression controls, evidence verification and reviewable release policies. A potential maintainer workflow would be to review PRs, reproduce issues with disposable fixtures and extend the negative controls. The repository is currently private. There is no independent evidence here of public usage or ecosystem reach. Before any application, confirm the applicant's active role, current published work, relevant review links, independent adoption evidence, authorization and the then-current official terms. No application has been submitted.
