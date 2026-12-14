# Publication checklist

This branch is for private evaluation. Budget for additional services is zero. No website, hosted test result or public release is implied by the files in this repository.

1. Review the source diff and run the [installation procedure](INSTALL.md) in a fresh directory. Repeat [Tasks and Guide](LOCAL_APPS.md) and the original Orbit Store case. Confirm capsule inspection and that changing a required check invalidates repair verification.
2. Independently review permissions, the [audit](AUDIT.md), third-party notices, release checksums, marker exclusion, private history and screenshots. Verify the source archive matches the reviewed commit with `git archive --format=zip --prefix=Ensay/ COMMIT > Ensay.zip`. Do not upload test databases, raw local app evidence or personal records.
3. Approve and merge the reviewed PR while private. Recheck the resulting main commit. The owner makes the final publication decision in GitHub Settings → General → Danger Zone → Change visibility. Keep private if any critical issue remains.
4. After public visibility is confirmed, run Actions → Verify → Run workflow on main. Review Linux, macOS and Windows separately. A skipped private job provides no platform evidence. Retain sandbox protections and standard public runners.
5. Set Settings → Pages → Source to GitHub Actions. Run Publish documentation manually on public main. Check the generated URL, the guide, images, links and mobile layout. The workflow uploads website/ only.
6. Review the exact release target, regenerate source and SHA-256 records after any merge changes, verify assets and approve the prerelease. If uploads are unavailable use GitHub's automatic source archives and committed records. Do not apply locally generated ZIP hashes to GitHub-repacked downloads. Publish external announcements only with separate approval.

## Announcement drafts · unpublished

**GitHub** — ENSAY 0.2 alpha brings local app rehearsals to Chromium. Start with a task that disappears after reload, export a proof and check a second revision against the same assertion. We welcome small reproducible cases and platform reports.

**Hacker News** — Show HN: ENSAY, a local test lab that checks whether a fix still exercises the failure. A passing test can quietly drop the assertion that mattered. We built paired controls for that case. The current app bridge supports a restricted GET-only subset. Feedback on the evidence format and its limits would help.

**Reddit and developer communities** — We built a free local testing lab with a reproducible persistence bug. Try changing the flow to omit the failed check, then compare that outcome with a genuine repair. We would like to hear which local build assumptions limit useful testing. Share synthetic examples only.
