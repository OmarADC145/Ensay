# Third-party software

## Private desktop evaluation

The optional Windows bundle includes the dependencies below. See [build inputs](desktop/build.py) for pinned hashes. The source ZIP excludes installed packages, models and runtime binaries. ENSAY remains Apache-2.0. Third-party components retain their own licenses.

- [Node.js 24.22.3](https://nodejs.org/dist/v24.22.3/) from the npm node-win-x64 distribution, with MIT and bundled credits in licenses/node-license.txt. The bootstrap contains Go standard library code under the BSD license in licenses/go.txt.
- [Chromium snapshot 1774582](https://storage.googleapis.com/chromium-browser-snapshots/Win_x64/1774582/chrome-win.zip), [source revision](https://chromium.googlesource.com/chromium/src/+/0d97740965a7afa727fc23f9a96e78823c18bd18). The build omits the standalone browser installer and interactive UI tests. See licenses/chromium-license.txt and the browser’s embedded chrome://credits. Before public distribution review its specific component, codec, notice and corresponding source obligations and update to a reviewed browser build.
- [ONNX Runtime Web and Common 1.24.3](https://github.com/microsoft/onnxruntime/tree/v1.24.3) under MIT, with licenses/ort-license.txt and licenses/ort-notices.txt. Only the Node CPU entry points, WASM and module files required for inference are shipped from the web distribution.
- [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2), [Xenova ONNX conversion and vocabulary](https://huggingface.co/Xenova/all-MiniLM-L6-v2/tree/751bff37182d3f1213fa05d7196b954e230abad9), Apache-2.0. Upstream quantized weights and vocabulary are unmodified in weights/. Apache license text in app/LICENSE. The llama.cpp server and GGUF benchmark model are separate evaluation inputs and are excluded.
- Dashboard fonts, scripts and icons retain the credits in app/docs/licenses/dashboard.txt. Playwright, React, Inter, axe-core and Zod notices remain in their package directories.

## Inventory and scope

The [package inventory](docs/licenses/npm.md) lists every external npm distribution in [package-lock.json](package-lock.json), including platform-specific packages, with its exact version, declared SPDX identifier, direct or transitive relationship and registry URL. The lock includes 166 external packages with 18 direct entries. Internal workspace links are excluded.

| Declared SPDX identifier | Runtime | Development and type packages | Total |
| --- | ---: | ---: | ---: |
| MIT | 9 | 97 | 106 |
| Apache-2.0 | 4 | 14 | 18 |
| MPL-2.0 | 1 | 12 | 13 |
| ISC | 2 | 6 | 8 |
| BSD-2-Clause | 0 | 5 | 5 |
| BSD-3-Clause | 10 | 2 | 12 |
| BlueOak-1.0.0 | 0 | 2 | 2 |
| OFL-1.1 | 2 | 0 | 2 |
| **Total** | **28** | **138** | **166** |

All 166 entries have npm registry URLs and SHA-512 integrity fields. The names, versions and declared licenses of 139 installed Linux package manifests matched the lock. 27 optional packages were absent on this OS.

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

## Source installations on Linux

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
