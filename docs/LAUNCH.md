# Publication checklist

V1 review starts with [scope and open gates](V1.md) and the [Windows owner trial](OMAR.md). Keep the draft private while native Windows, public test storefront and applicable OS qualifications are open. Qualify provider sandboxes separately or keep those readers experimental and off by default. Check private history, release archive and license notices before approving visibility. Each remote action below is a separate owner decision.

This branch is for private evaluation. Budget for additional services is zero. No website, hosted test result or public release is implied by the files in this repository.

Before a Windows release, exercise the [native checklist](OMAR.md) on a clean machine, record OS warnings and Credential Manager behavior, verify shutdown and the same exported proof after restart, rehearse failed startup, review browser redistribution rights, provision the owner signing key and verify a download from the final approved channel. Keep live provider support explicitly unqualified until tested with consent. No repository token belongs in the updater.

1. Review the source diff and run the [installation procedure](INSTALL.md) in a fresh directory. Run [Security lab](SECURITY_LAB.md) and review all three columns. Repeat [Tasks and Guide](LOCAL_APPS.md) and the original Orbit Store case. Confirm capsule inspection and that changing a required check invalidates repair verification.
2. Independently review permissions, the [audit](AUDIT.md), third-party notices, release checksums, marker exclusion, private history and screenshots. Verify the source archive matches the reviewed commit with `git archive --format=zip --prefix=Ensay/ COMMIT > Ensay.zip`. Do not upload test databases, raw local app evidence or personal records.
3. Approve and merge the reviewed PR while private. Recheck the resulting main commit. The owner makes the final publication decision in GitHub Settings → General → Danger Zone → Change visibility. Keep private if any critical issue remains.
4. After public visibility is confirmed, run Actions → Verify → Run workflow on main. Review Linux, macOS and Windows separately. A skipped private job provides no platform evidence. Retain sandbox protections and standard public runners.
5. Set Settings → Pages → Source to GitHub Actions. Run Publish documentation manually on public main. Check the generated URL, the guide, images, links and mobile layout. The workflow uploads website/ only.
6. Review the exact release target, regenerate source and SHA-256 records after any merge changes, verify assets and approve the prerelease. If uploads are unavailable use GitHub's automatic source archives and committed records. Do not apply locally generated ZIP hashes to GitHub-repacked downloads. Publish external announcements only with separate approval.

## Announcement drafts · unpublished

**GitHub** — ENSAY 0.3 beta candidate brings local app rehearsals to Chromium. Start with a task that disappears after reload, export a proof and check a second revision against the same assertion. We welcome small reproducible cases and platform reports.

**Hacker News** — Show HN: ENSAY, a local test lab that checks whether a fix still exercises the failure. A passing test can quietly drop the assertion that mattered. We built paired controls for that case. The current app bridge supports a restricted GET-only subset. Feedback on the evidence format and its limits would help.

**Reddit and developer communities** — We built a free local testing lab with a reproducible persistence bug. Try changing the flow to omit the failed check, then compare that outcome with a genuine repair. We would like to hear which local build assumptions limit useful testing. Share synthetic examples only.

## 0.3 review notes and additional unpublished drafts

The review branch is phase-ii/local-launch on [PR 1](https://github.com/OmarADC145/Ensay/pull/1). Inspect [Actions](https://github.com/OmarADC145/Ensay/actions/workflows/verify.yml), [Pages settings](https://github.com/OmarADC145/Ensay/settings/pages), [manual site publication](https://github.com/OmarADC145/Ensay/actions/workflows/pages.yml) and [release records](https://github.com/OmarADC145/Ensay/releases). Keep the earlier draft separate. Never promote an obsolete commit. Use a source archive from the approved SHA when custom uploads are unavailable.

**X** — A successful API reply can still leave the wrong text on screen. Rehearse that failure in ENSAY, compare the UI check after a change and inspect the evidence locally. Free, Apache-2.0, no required model.

**LinkedIn** — We built a small React journal that acknowledges an edit and shows stale information. ENSAY follows the change from a synthetic request to a browser assertion. It rejects a repair that drops the original test. We welcome independent trials with disposable local builds and small reproducible examples.

**Testing communities** — Try the Daybook scenario, then remove the title check and compare both decisions. We are especially interested in evidence that would make the result clearer to someone reviewing a change.
