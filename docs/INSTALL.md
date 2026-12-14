# Install and verify

Use a regular local account and Node.js 24.15+ with npm. The measured version was 24.22.3 with npm 11.19.1. Extract the source ZIP into a writable directory or check out the reviewed branch. A ZIP needs no Git installation. Verify the checksum against the maintainer's record and review the source. No signed native installer is offered.

```sh
node setup.mjs --check
node setup.mjs
```

The check prints platform and runtime versions. Setup runs npm ci, installs the pinned Playwright headless Chromium shell, builds the dashboard and starts the server. Use --no-start to stop after building. The first installation needs network access. Later use `npm start` offline from the same directory. Open http://127.0.0.1:3000 and stop with Ctrl+C. No model is installed.

| Platform | Status | What to check |
| --- | --- | --- |
| Linux x64 | VERIFIED in one Cloud environment | Node 24.22.3, browser libraries present, sandbox available |
| macOS | BLOCKED pending a real run | Use Terminal, the same commands and standard macos-15 CI |
| Windows | BLOCKED pending a real run | Extract to a short local path, open Command Prompt and run the same commands. Use npm.cmd if PowerShell restricts scripts |
| Other Linux environments, ARM, WSL | EXPERIMENTAL | Verify sandbox and browser dependencies independently |

## Troubleshooting

- Missing browser executable after an update — run `npm run browser` as the same user. Consult [Playwright system requirements](https://playwright.dev/docs/intro#system-requirements) for OS packages. If sandbox startup fails, use a supported machine with Chromium sandboxing available. Keep OS protections enabled.
- Port conflict — use `ENSAY_PORT=3100 npm start` on Unix or `set ENSAY_PORT=3100` before `npm start` in Command Prompt. Match the port for CLI commands. Choose a different fixture port.
- Unexpected project list — start from the same folder or set ENSAY_DATA to a dedicated private directory. Stop the server and back up the whole directory before upgrades. v2 adds a table on first open. Restore the backup to downgrade.
- Slow machine — set ENSAY_LOW_RESOURCE=1 before starting. This reduces transport and sampling budgets. Keep the setting constant for comparisons.
- Connection rejected — confirm the exact marker response, IPv4 listener, correct port, three attempts and ten-minute setup window. Generate a new marker if needed. A successful health check only verifies the marker.
- Inconclusive run — inspect policy and system events, verify browser installation and retry with a small supported build. A blocked page cannot prove a repair.

## FAQ

**Can I use production data?** Use a disposable copy with synthetic content. Captures, scenario values and SQLite are readable by the local user.

**Can I run a development server?** The GET-only subset excludes common hot reload, inline scripts, API writes and URL parameters. Prefer a static test build with relative paths. See [Local apps](LOCAL_APPS.md).

**Do I need Ollama?** All verification and evidence workflows run without it. Model Hub is optional.
