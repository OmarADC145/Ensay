# Windows desktop evaluation

**2.0.0-preview.1 · Experimental.** The version in package.json identifies the source workspace. The desktop manifest has an independent monotonic build number. This is an owner trial. No Windows release, Authenticode certificate, public update feed or native acceptance is claimed.

## Use the installer

Compare the SHA-256 with the [review record](records/reimagined.json) from the reviewed commit. Keep Microsoft Defender, SmartScreen, sandboxing and enterprise policy enabled. If the executable is blocked, stop and record the exact warning. No operating system signing dialog was observed in the Linux build environment. The Ed25519 signature authenticates updates against the already installed key. First install requires an independently trusted digest.

Start **ENSAY-Setup.exe** as a regular user on current Windows x64. Reserve at least 1.5 GB for installation plus the downloaded file. The installer asks before writing, extracts the browser and app, creates a Start menu shortcut through Windows PowerShell and opens the window. No separate Node installation, terminal, account, site verification or browser setup is part of this path. Close the window to stop ENSAY. Reopen **ENSAY** from Start. If installation fails, check free space, company policy for shortcut creation and write access to the profile. The dashboard uses a private OS pipe with no dashboard port. The former loopback origin’s appearance preferences may need to be selected again. Projects, model settings and run records use separate storage.

The home screen offers public HTTPS review, **Import ZIP** and **Try demo**. In the original demo, expect a failed order. Choose **Explain with AI → Prepare model → Explain now**. The model files are included. First preparation verifies and copies 22.1 MiB. A previously prepared copy is reused. The desktop does not require a network connection for this flow. See [model limits and API privacy](MODEL_ADAPTERS.md).

## Data locations and removal

All paths below are relative to `%LOCALAPPDATA%\Ensay`.

| Location | Contents |
| --- | --- |
| `ENSAY.exe` and `versions\<sequence>` | Supervisor and versioned application, Node 24.22.3, Chromium snapshot 1774582 and model assets |
| `data` | SQLite, project history, screenshots, AI selection and prepared model |
| `profile` | Dedicated Chromium profile with local display preferences |
| `exports` | Explicit downloads in desktop.2, including .proof and JSON files. The save notification gives the generated filename |
| `backup` | Previous pre-migration copy of data. It can still contain results deleted after the update |

Close the app before copying data, profile and exports to a private encrypted backup. The older source launcher's .ensay directory is independent. No automatic import or removal of its data occurs. Credentials are managed separately by Windows. Use **Disconnect API** for each configured provider and revoke the corresponding grants. To uninstall manually after exit, remove the private installation directory and the ENSAY shortcut under the current user's Start menu Programs. Keep backups only as long as needed. There is no Windows Apps & Features registration.

## Update protocol

Open **Settings → Updates**. Use the review file chooser for this build. **Check & download** explicitly requests the latest public GitHub asset at a fixed address without a token. No unattended check, silent install or private repo credential. A missing asset is expected until a future approved release. Download attempts are bounded, cancellable and restart from the beginning.

1. The local service streams at most 700 MiB to temporary storage. A trusted installed supervisor verifies a newer sequence, the Ed25519 signature and SHA-256 of all executable and ZIP bytes. Only verified release notes are presented.
2. Choose **Update and restart** after reviewing the notes. Finish or cancel active work first. The service verifies again, checks the reviewed digest and closes the window, browser and database.
3. The supervisor rechecks the package and extracts regular files into a staging directory. The bundle limits are 30,000 files, 500 MiB per file and 1,800 MiB total. The old installation stays intact.
4. A backup and recovery marker precede candidate startup. SQLite and AI preferences are restored on startup failure or an interrupted migration. Commit requires the local dashboard to render in a sandboxed window within 55 seconds. A crash after readiness requires manual investigation. The shared profile, exports and credential vault are not migrated or restored by this transaction.
5. Keep space for both builds, the download, the data backup and a recovery copy. Old version directories can accumulate. The bootstrap is stable across updates. A launcher change or signing key rotation requires a separately reviewed installation.

The trailer consists of UTF-8 JSON bytes, a 64-byte Ed25519 signature over those exact bytes, a 4-byte little-endian JSON length and ASCII `ENSAY01!`. The JSON includes version, sequence, notes, prefix length and digest of the PE prefix plus ZIP. The digest is distinct from the SHA-256 of the complete download. The trust root for this evaluation is disposable. Before distribution the owner must establish a durable signing key under their control and rebuild the first trusted installer. Do not publish the review key as a production trust root.

## Reproduce on a Linux build host

Use a clean checkout, Python 3.11+ with cryptography, curl, Go 1.27.5 and Node 24.22.3 with npm. Generate a separate Ed25519 PEM outside the checkout with restricted permissions. Preserve that key securely if future packages should update the same installation. Do not commit it.

```sh
npm ci
npm run build
(cd desktop && go test ./... && go vet ./... && GOOS=windows GOARCH=amd64 go vet ./...)
umask 077
mkdir -p ../private-assets ../artifacts
# Only once for a new, isolated test channel
openssl genpkey -algorithm ED25519 -out ../private-assets/test-key.pem
python3 desktop/build.py --assets ../private-assets --key ../private-assets/test-key.pem \
  --sequence 303 --version 2.0.0-preview.1 --notes "Owner evaluation" --out ../artifacts
python3 desktop/verify.py ../artifacts/ENSAY-Setup.exe PUBLIC_KEY_HEX_FROM_BUILD
```

The builder checks pinned upstream hashes. Use a fresh output directory for each version. Sign a different version with a higher sequence using the same owner key to test upgrading. Local recompilation with another key produces a different hash. See [licenses](../THIRD_PARTY.md) and [actual checks](records/desktop.json).

With a private X display and Playwright's full Chromium available, run `ENSAY_MODEL_SOURCE=../private-assets python3 -B desktop/rehearse.py` from the repository root. The isolated Linux harness uses its own key, system Node, sandboxed Chromium and an injected test driver absent from Windows. It drives a real app window, exports a capsule, rejects truncated, modified and replayed packages, updates between two labelled builds of the current code, then tries a signed fixture that corrupts a disposable preference and exits before readiness. It compares project and run IDs, screenshot and proof hashes, model presence and a non-default provider after restart and recovery. [Recorded result](records/update.json). The fixture uses a compatible schema. This does not qualify a future database migration, Windows file locking or Windows Credential Manager.
