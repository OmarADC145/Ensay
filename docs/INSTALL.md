# Install and verify

For the private Windows x64 installer, use the [desktop guide](DESKTOP.md) or [Spanish acceptance guide](OMAR.md). The following procedure is for source installations.

Use a regular local account and Node.js 24.15+ with npm. The measured version was 24.22.3 with npm 11.19.1. Extract the source ZIP into a writable directory or check out the reviewed branch. A ZIP needs no Git installation. Verify the checksum against the maintainer's record and review the source. No signed native installer is offered.

```sh
node setup.mjs --check
node setup.mjs
```

The first command checks prerequisites without downloading anything. The second installs npm packages and the Playwright headless shell, builds the apps, checks Chromium offline and starts the loopback server. Windows users can instead double-click **Start-Ensay.cmd** after reviewing the extracted source. This experimental source launcher needs Node and npm. There is no signed native installer. [Spanish Windows guide](OMAR.md).

Open the printed address, normally http://127.0.0.1:3000. Press Ctrl+C to stop. Reopen from the same folder with the same command. After a successful setup, reopening checks the installed browser and skips downloads. If you replace source files, run `node setup.mjs --repair` to rebuild. The local installation marker tracks the lockfile, OS, architecture and Node major version. It is not a signature. Use `--doctor` to check the browser, `--no-start` for fresh installation without launching, or `--start` to require an existing setup. No model is installed.

| Platform | Status | What to check |
| --- | --- | --- |
| Linux x64 | VERIFIED in one Cloud environment | Node 24.22.3, browser libraries present, sandbox available |
| macOS | BLOCKED pending a real run | Use Terminal, the same commands and standard macos-15 CI |
| Windows | Owner reported successful setup and launch before Connect. Updated workflow pending | Extract to a short local path, open Command Prompt and run the same commands. Use npm.cmd if PowerShell restricts scripts |
| Other Linux environments, ARM, WSL | EXPERIMENTAL | Verify sandbox and browser dependencies independently |

## First inspection

Open Mission Control, paste a public storefront domain and choose **Page review → Start inspection**. Try **Save report** and, when available, **Recheck**. The [website guide](CONNECT.md) explains the network limits. No marker is required. For an offline first run choose **Run checkout flow** under the demo instead.

For Windows acceptance, extract the updated source into a new folder. Close any older running instance first. Run the two setup commands in Command Prompt and open the displayed address. Confirm the website field appears before the demo. Check an approved public test page, then try cancellation and saving an inspection. Record Windows, Node, browser and revision, plus the exact status or redacted error. Keep credentials out of reports.

## Troubleshooting

- Missing browser executable after an update — run `npm run browser` as the same user. Consult [Playwright system requirements](https://playwright.dev/docs/intro#system-requirements) for OS packages. If sandbox startup fails, use a supported machine with Chromium sandboxing available. Keep OS protections enabled.
- Port conflict — use `ENSAY_PORT=3100 npm start` on Unix or `set ENSAY_PORT=3100` before `npm start` in Command Prompt. Match the port for CLI commands. Choose a different fixture port.
- Unexpected project list — start from the same folder or set ENSAY_DATA to a dedicated private directory. Stop the server and back up the whole directory before upgrades. v2 adds a table on first open. Restore the backup to downgrade.
- Slow machine — set ENSAY_LOW_RESOURCE=1 before starting. This reduces transport and sampling budgets. Keep the setting constant for comparisons.
- Advanced local connection rejected — confirm the exact marker response, IPv4 listener, correct port, three attempts and ten-minute setup window. Generate a new marker if needed. A successful health check only verifies the marker.
- Inconclusive run — inspect policy and system events, verify browser installation and retry with a small supported build. A blocked page cannot prove a repair.

## FAQ

**Can I use production data?** Use a disposable copy with synthetic content. Captures, scenario values and SQLite are readable by the local user.

**Can I run a development server?** The GET-only subset excludes common hot reload, inline scripts, API writes and URL parameters. Prefer a static test build with relative paths. See [Local apps](LOCAL_APPS.md).

**Do I need Ollama?** All verification and evidence workflows run without it. Model Hub is optional.

## 0.3 launchers

Run `node setup.mjs --doctor` after installation to launch a real, offline Chromium session and check that it renders a title. Setup performs this check automatically. It requests sandboxing and fails on a failed launch. The check alone cannot certify OS isolation. Use `node setup.mjs --start` to reuse the built files.

On Windows the experimental **Start-Ensay.cmd** launcher looks for Node and invokes setup on a fresh extraction. A previously built checkout uses the start path. Review the script before running it. Respect local download and execution policies. Use a new folder for a release update.

## Backup, update, restore and uninstall

1. Close the dashboard server and fixture terminals. Copy the whole .ensay directory, or the directory selected with ENSAY_DATA, into private storage. The database and snapshots are sensitive.
2. Install the new source in an empty directory. Copy the backup into the new .ensay directory before starting. Keep an untouched backup. Reconnect any app whose port or ownership marker changed.
3. For rollback, stop the new server, use the old source and restore the untouched directory. Opening an upgraded database with older code may fail.
4. To uninstall, close ENSAY, remove the temporary marker from the test app and delete only the ENSAY installation directory and its dedicated data if no longer needed. The Playwright browser cache may be shared with other projects. Do not remove shared runtimes, Node, or unrelated caches.

## Platform qualification

On each unverified OS start from a fresh ZIP with no node_modules. Run setup with --no-start, then --doctor and the [test commands](TESTING.md). Use the full path from Command Prompt for paths with spaces on Windows. Start ENSAY twice and check persistence. Test cancellation, recovery and the marker workflow. Record the OS version, CPU architecture, Node, npm, Chromium and failing command. On Windows additionally try Start-Ensay.cmd twice. Public CI does not replace launcher and accessibility checks by a local user.
