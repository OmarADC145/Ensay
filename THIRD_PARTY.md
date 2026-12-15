# Third-party software

The 0.3 release retains the 0.2 external npm resolutions. Daybook uses the existing React and Vite packages. The distribution is source-only. Generated JavaScript, Python wheels, model weights, Chromium and installed dependencies are excluded. The static website embeds only the project assets and fonts listed below.

The 0.2 workspace version change has no new npm dependency or external lockfile resolution. The static guide uses the same Inter and IBM Plex Mono fonts with their OFL notices under website/assets. The original wireframe, mark and screenshots of synthetic runs are included with this source. The reference [model experiment](docs/MODELS.md) distributes results and evaluation code only. No weights, Python runtimes or browser binaries are bundled. Apache-2.0 remains the project license. Preserve upstream notices when redistributing dependencies.

ENSAY’s original code is available under [Apache-2.0](LICENSE). Dependencies and fonts retain their own terms. This review covers a source release that installs separate packages with npm. For a built dashboard, include the [dashboard notices](docs/licenses/dashboard.txt) alongside the assets. Keep browser binaries, the Node.js installation and dependency caches out of source release archives.

## Inventory and scope

The [package inventory](docs/licenses/npm.md) lists every external npm distribution in [package-lock.json](package-lock.json), including platform-specific packages, with its exact version, declared SPDX identifier, direct or transitive relationship and registry URL. Checks on 2026-12-14 found 150 entries, with 17 direct dependencies and 133 transitive dependencies. Internal workspaces and their local links are excluded.

| Declared SPDX identifier | Runtime | Development and type packages | Total |
| --- | ---: | ---: | ---: |
| MIT | 4 | 99 | 103 |
| Apache-2.0 | 2 | 14 | 16 |
| MPL-2.0 | 1 | 12 | 13 |
| ISC | 1 | 6 | 7 |
| BSD-2-Clause | 0 | 5 | 5 |
| BSD-3-Clause | 0 | 2 | 2 |
| BlueOak-1.0.0 | 0 | 2 | 2 |
| OFL-1.1 | 2 | 0 | 2 |
| **Total** | **10** | **140** | **150** |

All 150 entries have npm registry URLs and SHA-512 integrity fields. The version, name and license in 123 installed Linux x64 package manifests matched the lockfile. For the remaining 27 optional platform packages, the published npm registry metadata matched the pinned names, versions, licenses and integrity hashes. Those binaries were not installed or tested. The two `devOptional` entries are React type declarations and their CSS types. Root development dependencies include Vite, TypeScript, ESLint and Prettier.

This counts declarations, including multiple versions of a package where present. A published npm archive can contain additional code and notices, as the Lucide, axe-core and Playwright examples below show. The inventory does not independently audit every embedded source or platform binary.

## Dashboard distribution

The [combined notice file](docs/licenses/dashboard.txt) keeps the upstream license texts and credits with the frontend. It includes notices for build helpers that may appear in emitted JavaScript.

| Component | Terms and action |
| --- | --- |
| React 19.3.1, React DOM 19.3.1, Scheduler 0.28.0 | All three packages provide the same MIT text. Preserve the Meta Platforms copyright and permission notice |
| Zod 4.6.7 | Preserve Colin McDonnell’s MIT notice |
| Lucide React 1.91.0 | Preserve the ISC notice **and** Cole Bemis’s MIT notice for icons derived from Feather. The package license lists those icons |
| Inter Variable 5.3.2 and IBM Plex Mono 5.3.2 from Fontsource | Both packages include SIL Open Font License 1.1. Retain the font copyright notices and licenses with the font files. Keep fonts under OFL and check reserved names before modifying them. See the [OFL FAQ](https://openfontlicense.org/ofl-faq/) |
| Vite 8.4.2 and Rolldown 1.4.0 | MIT core texts and Rolldown’s bundled notices are included for generated helpers. If redistributing the tools themselves, also retain their complete package notices, including Vite’s `LICENSE.md` |

The Fontsource numbers are npm package versions. The original typefaces are [Inter](https://github.com/rsms/inter) and [IBM Plex](https://github.com/IBM/plex). Bundling unmodified OFL fonts alongside Apache-licensed application code leaves the application license intact.

## Test runner and build tools

**Accessibility.** The runner loads [axe-core 4.14.1](https://github.com/dequelabs/axe-core/tree/v4.14.1) as a separate unmodified MPL-2.0 component in the lab browser. Its [notice and license file](docs/licenses/axe-core.txt) contains the source location and its bundled MIT and ISC credits. The [npm distribution](https://registry.npmjs.org/axe-core/-/axe-core-4.14.1.tgz) also contains the unminified build.

**Stylesheets.** [Lightning CSS 1.33.0](https://github.com/parcel-bundler/lightningcss/tree/v1.33.0) and its platform bindings are MPL-2.0 development tools. Processing ENSAY’s CSS with them leaves the original application source under its own terms.

**File boundaries.** The [Mozilla MPL FAQ](https://www.mozilla.org/en-US/MPL/2.0/FAQ/) explains combining covered files with separately licensed code. Keep covered files separate, retain notices and make the corresponding covered source available under MPL-2.0 if distributing executable forms. Provide recipients a usable source location for that exact version, including any changes. Keep changes to covered files under MPL-2.0. This arrangement supports Apache-2.0 for ENSAY’s own files.

**Automation.** [Playwright and Playwright Core 1.66.0](https://github.com/microsoft/playwright/tree/v1.66.0) use Apache-2.0. If repackaging them, retain their `LICENSE`, `NOTICE`, `ThirdPartyNotices.txt` and `lib/**/*.LICENSE` files. These include attribution for Puppeteer-derived code and licenses for bundled libraries and codecs.

**Other development tools.** MIT, ISC, BSD-2-Clause, BSD-3-Clause, Apache-2.0 and BlueOak-1.0.0 permit use in this development pipeline. If distributing these packages, preserve applicable license and copyright notices, disclaimers, required NOTICE content and change notices. Observe endorsement and trademark restrictions.

## Host runtime and browser downloads

[Node.js](https://nodejs.org/en/download) and its system dependencies are installed separately. [Playwright browser installation](https://playwright.dev/docs/browsers) selects binaries for the platform. Inspect the planned downloads without installing them.

```sh
npx --no-install playwright install --dry-run chromium --only-shell
```

The reviewed Linux x64 configuration resolves Chrome Headless Shell 160.0.8195.19 (revision 1259) and FFmpeg revision 1013. Installing the full Chromium target also downloads Chrome for Testing. See the [Chrome for Testing project](https://github.com/GoogleChromeLabs/chrome-for-testing) and the [Chromium license](https://chromium.googlesource.com/chromium/src/+/main/LICENSE). The headless shell carries its own `LICENSE.headless_shell` with Chromium’s BSD-style notice and individual component terms. The Linux FFmpeg download carries `COPYING.LGPLv2.1`. [FFmpeg licensing](https://ffmpeg.org/legal.html) depends on the actual build configuration.

The npm package’s Apache license does not cover these downloads. Review the specific binary terms, source obligations and platform-specific components separately before distributing any browser image, desktop bundle or offline installer.

## Updating dependencies

1. Run `npm ci` and inspect changes to the lockfile, including optional packages and their integrity fields.
2. Compare installed package manifests and embedded license or notice files. Review license changes and newly introduced native tools.
3. Refresh the inventory, totals and corresponding source links. Compare the license text with the exact package versions used by the release.
4. Inspect emitted JavaScript, CSS, font files and release archive contents. Include the applicable notice files with standalone distributions.
